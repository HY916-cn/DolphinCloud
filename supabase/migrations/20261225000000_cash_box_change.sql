-- 配钞 from the cash box (PHASE-2.md §4, §7.1): a withdrawal, the change of a cash 兑换 and a loan paid out in cash take
-- notes the teller's cash box holds now (the 应有 of the open duty, none below 0, with the notes the student just handed
-- over for 兑换): the exact amount in as few notes as it can, the larger notes first among as few. When the box cannot
-- make the amount the business is refused (CHANGE_UNAVAILABLE) with what it can pay and the notes to fetch, so the
-- teller fetches more 备用金 (add_float) first. cash_plan shows the plan before the business. A duty with no 备用金
-- recorded (begun before there was one) and payouts by no teller on duty split the amount as before, largest notes first.

-- The notes in p_user's cash box now: the expected notes of their open duty (none below 0); null when they are off duty
-- or the duty has no 备用金 recorded.
create function app_private.duty_box(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (select jsonb_object_agg(e.key, greatest(e.value::integer, 0))
    from jsonb_each_text(app_private.duty_cash(d) -> 'expected' -> 'counts') e)
  from public.duty d join public.cash_counts c on c.duty_id = d.id
  where d.user_id = p_user and d.ended_at is null
$$;

-- Notes p_a and p_b together.
create function app_private.cash_add(p_a jsonb, p_b jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, coalesce((p_a ->> k)::integer, 0) + coalesce((p_b ->> k)::integer, 0)), '{}')
  from (select jsonb_object_keys(coalesce(p_a, '{}')) union select jsonb_object_keys(coalesce(p_b, '{}'))) x(k)
$$;

-- p_amount out of p_box ({"denomination": count}, a count below 0 as 0) in p_faces (the configured denominations by
-- default): of the sums up to p_amount the box can make exactly, the largest (paid), in as few notes as it can, the
-- larger notes first among as few (counts, the denominations used); short = p_amount − paid, fetch the fewest notes of
-- any number making it, in_box the HTB the box holds. As client/src/lib/cash.ts planPayout. Each denomination's fewest
-- notes come from the smaller ones' by a sliding minimum: p_amount × the denominations steps.
create function app_private.box_change(p_box jsonb, p_amount integer, p_faces integer[] default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c_inf constant integer := 1000000000;
  v_d integer[] := array(select distinct f from unnest(coalesce(p_faces,
    array(select d::integer from jsonb_array_elements_text(app_private.setting('denominations')) d))) f where f > 0 order by 1 desc);
  v_n integer := cardinality(v_d);
  v_w integer := p_amount + 1;
  v_f integer[];  -- v_f[(i - 1) * v_w + s + 1]: the fewest notes of v_d[i..n] the box holds making s (i = n + 1: of none)
  v_k integer;
  v_qt integer[];
  v_qv integer[];
  v_head integer;
  v_tail integer;
  v_g integer;
  v_j integer;
  v_s integer;
  v_c integer;
  v_max integer;
  v_left integer;
  v_notes jsonb := '{}';
  v_total integer;
  v_fetch jsonb := '{}';
begin
  v_total := (select coalesce(sum(f * greatest(coalesce((p_box ->> f::text)::integer, 0), 0)), 0)::integer from unnest(v_d) f);
  if p_amount is null or p_amount <= 0 then
    return jsonb_build_object('counts', '{}'::jsonb, 'paid', 0, 'short', 0, 'fetch', '{}'::jsonb, 'in_box', v_total);
  end if;
  v_f := array_fill(c_inf, array[(v_n + 1) * v_w]);
  v_f[v_n * v_w + 1] := 0;
  for i in reverse v_n .. 1 loop
    v_k := least(greatest(coalesce((p_box ->> v_d[i]::text)::integer, 0), 0), p_amount / v_d[i]);
    for r in 0 .. least(v_d[i] - 1, p_amount) loop
      -- along s = r + j·d: f(s) = j + min over the last v_k + 1 positions t of (f_next(r + t·d) − t)
      v_qt := '{}';
      v_qv := '{}';
      v_head := 1;
      v_tail := 0;
      v_j := 0;
      v_s := r;
      while v_s <= p_amount loop
        if v_f[i * v_w + v_s + 1] < c_inf then
          v_g := v_f[i * v_w + v_s + 1] - v_j;
          while v_tail >= v_head and v_qv[v_tail] >= v_g loop
            v_tail := v_tail - 1;
          end loop;
          v_tail := v_tail + 1;
          v_qt[v_tail] := v_j;
          v_qv[v_tail] := v_g;
        end if;
        while v_tail >= v_head and v_qt[v_head] < v_j - v_k loop
          v_head := v_head + 1;
        end loop;
        if v_tail >= v_head then
          v_f[(i - 1) * v_w + v_s + 1] := v_j + v_qv[v_head];
        end if;
        v_s := v_s + v_d[i];
        v_j := v_j + 1;
      end loop;
    end loop;
  end loop;
  v_max := p_amount;
  while v_f[v_max + 1] >= c_inf loop
    v_max := v_max - 1;
  end loop;
  v_left := v_max;
  for i in 1 .. v_n loop
    v_c := least(greatest(coalesce((p_box ->> v_d[i]::text)::integer, 0), 0), v_left / v_d[i]);
    while v_c > 0 and v_f[i * v_w + v_left - v_c * v_d[i] + 1] + v_c <> v_f[(i - 1) * v_w + v_left + 1] loop
      v_c := v_c - 1;
    end loop;
    if v_c > 0 then
      v_notes := v_notes || jsonb_build_object(v_d[i]::text, v_c);
      v_left := v_left - v_c * v_d[i];
    end if;
  end loop;
  if v_max < p_amount then
    -- as many of each as the rest could take: no limit
    v_fetch := app_private.box_change((select jsonb_object_agg(f::text, (p_amount - v_max) / f) from unnest(v_d) f),
      p_amount - v_max, v_d) -> 'counts';
  end if;
  return jsonb_build_object('counts', v_notes, 'paid', v_max, 'short', p_amount - v_max, 'fetch', v_fetch, 'in_box', v_total);
end
$$;

-- The notes p_user pays p_amount out in, p_in (notes just handed over) put in the box first; CHANGE_UNAVAILABLE
-- ({"amount","paid","short","fetch","in_box"}) when the box cannot make it. Split as make_change does when p_user has
-- no box (off duty, or a duty with no 备用金 recorded).
create function app_private.pay_out(p_user uuid, p_amount integer, p_in jsonb default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_box jsonb := app_private.duty_box(p_user);
  v_plan jsonb;
begin
  if v_box is null then
    return app_private.make_change(p_amount);
  end if;
  v_plan := app_private.box_change(app_private.cash_add(v_box, p_in), p_amount);
  if (v_plan ->> 'short')::integer > 0 then
    perform app_private.fail('CHANGE_UNAVAILABLE', jsonb_build_object('amount', p_amount) || (v_plan - 'counts'));
  end if;
  return v_plan -> 'counts';
end
$$;

-- 配钞方案 for the counter (取款, 兑换找零, 现金放款): p_amount paid out, after p_received (the notes the student hands
-- over for 兑换) go into the box. {"amount","box","counts","paid","short","fetch","in_box"}: box is the notes in the box
-- now, every denomination; counts the notes of paid (all of p_amount when short is 0); the rest as box_change. A duty
-- with no 备用金 recorded has box and in_box null and the split of before as counts.
create function public.cash_plan(p_amount integer, p_received jsonb default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller');
  v_box jsonb;
begin
  if not exists (select 1 from public.duty where user_id = v_me and ended_at is null) then
    perform app_private.fail('OFF_DUTY');
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000 then
    perform app_private.fail('INVALID_AMOUNT');
  end if;
  if p_received is not null then
    perform app_private.cash_total(p_received);
  end if;
  v_box := app_private.duty_box(v_me);
  if v_box is null then
    return jsonb_build_object('amount', p_amount, 'box', null, 'in_box', null, 'counts', app_private.make_change(p_amount),
      'paid', p_amount, 'short', 0, 'fetch', '{}'::jsonb);
  end if;
  return jsonb_build_object('amount', p_amount, 'box', app_private.cash_notes(v_box))
    || app_private.box_change(app_private.cash_add(v_box, p_received), p_amount);
end
$$;
revoke execute on function public.cash_plan(integer, jsonb) from public, anon;
grant execute on function public.cash_plan(integer, jsonb) to authenticated;

-- 取款 as in 20261102001000_ledger_settings.sql, the notes from the cash box (pay_out).
create or replace function public.withdraw(p_id uuid, p_student_no text, p_amount integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller');
  v_account public.accounts := app_private.lock_account(p_student_no, v_me);
  v_single integer := app_private.division_limit('withdraw_single_limit', p_student_no);
  v_daily integer := app_private.division_limit('withdraw_daily_limit', p_student_no);
  v_today integer;
  v_txn public.txns;
begin
  select * into v_txn from public.txns where id = p_id;
  if found then
    return app_private.txn_result(v_txn);
  end if;
  if p_amount is null or p_amount <= 0 then
    perform app_private.fail('INVALID_AMOUNT');
  end if;
  if p_amount > v_single then
    perform app_private.fail('WITHDRAW_SINGLE_LIMIT', jsonb_build_object('limit', v_single));
  end if;
  v_today := app_private.withdrawn_today(p_student_no);
  if v_today + p_amount > v_daily then
    perform app_private.fail('WITHDRAW_DAILY_LIMIT',
      jsonb_build_object('limit', v_daily, 'remaining', greatest(v_daily - v_today, 0)));
  end if;
  if p_amount > v_account.balance then
    perform app_private.fail('INSUFFICIENT_BALANCE',
      jsonb_build_object('balance', v_account.balance, 'short', p_amount - v_account.balance));
  end if;
  update public.accounts set balance = balance - p_amount, total_out = total_out + p_amount, updated_at = now()
  where student_no = p_student_no returning * into v_account;
  insert into public.txns (id, type, student_no, amount, balance_delta, balance_after, cash_delta, denominations, operator_id, device_id)
  values (p_id, 'withdraw', p_student_no, p_amount, -p_amount, v_account.balance, -p_amount, app_private.pay_out(v_me, p_amount),
    v_me, app_private.request_header('x-device-id'))
  returning * into v_txn;
  return app_private.txn_result(v_txn);
end
$$;

-- 兑换 as in 20261220000100_product_price_limit.sql, the change from the cash box with the notes received (pay_out).
create or replace function public.purchase(p_id uuid, p_student_no text, p_items jsonb, p_payment text, p_cash_received jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller');
  v_account public.accounts := app_private.lock_account(p_student_no, v_me);
  v_txn public.txns;
  v_ids uuid[];
  v_qtys integer[];
  v_item record;
  v_due bigint := 0;
  v_received integer;
begin
  select * into v_txn from public.txns where id = p_id;
  if found then
    return app_private.txn_result(v_txn);
  end if;
  if p_payment is null or p_payment not in ('account', 'cash') then
    perform app_private.fail('INVALID_INPUT', '{"field":"payment"}');
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 or exists (
       select 1 from jsonb_array_elements(p_items) e
       where coalesce(e ->> 'qty', '') !~ '^[1-9][0-9]{0,3}$'
          or coalesce(e ->> 'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    perform app_private.fail('INVALID_INPUT', '{"field":"items"}');
  end if;

  select array_agg(product_id order by product_id), array_agg(qty order by product_id) into v_ids, v_qtys
  from (select (e ->> 'product_id')::uuid as product_id, sum((e ->> 'qty')::integer)::integer as qty
        from jsonb_array_elements(p_items) e group by 1) s;
  perform 1 from public.products where id = any(v_ids) order by id for update;

  for v_item in
    select i.product_id, i.qty, p.id, p.name, p.price, p.stock, p.listed
    from unnest(v_ids, v_qtys) i(product_id, qty) left join public.products p on p.id = i.product_id
    order by i.product_id
  loop
    if v_item.id is null then
      perform app_private.fail('PRODUCT_NOT_FOUND', jsonb_build_object('product_id', v_item.product_id));
    end if;
    if not v_item.listed then
      perform app_private.fail('PRODUCT_UNLISTED', jsonb_build_object('product_id', v_item.product_id, 'name', v_item.name));
    end if;
    if v_item.stock < v_item.qty then
      perform app_private.fail('OUT_OF_STOCK',
        jsonb_build_object('product_id', v_item.product_id, 'name', v_item.name, 'stock', v_item.stock));
    end if;
    v_due := v_due + v_item.price::bigint * v_item.qty;
  end loop;

  if p_payment = 'account' then
    if v_due > v_account.balance then
      perform app_private.fail('INSUFFICIENT_BALANCE',
        jsonb_build_object('balance', v_account.balance, 'short', v_due - v_account.balance));
    end if;
    update public.accounts set balance = balance - v_due, total_spent = total_spent + v_due, updated_at = now()
    where student_no = p_student_no returning * into v_account;
  else
    v_received := app_private.cash_total(p_cash_received);
    if v_received < v_due then
      perform app_private.fail('CASH_NOT_ENOUGH', jsonb_build_object('due', v_due, 'received', v_received));
    end if;
  end if;

  insert into public.txns (id, type, student_no, amount, balance_delta, balance_after, cash_delta, payment,
    denominations, change_given, operator_id, device_id)
  values (p_id, 'purchase', p_student_no, v_due,
    case when p_payment = 'account' then -v_due else 0 end, v_account.balance,
    case when p_payment = 'cash' then v_due else 0 end, p_payment,
    case when p_payment = 'cash' then p_cash_received end,
    case when p_payment = 'cash' then app_private.pay_out(v_me, (v_received - v_due)::integer, p_cash_received) end,
    v_me, app_private.request_header('x-device-id'))
  returning * into v_txn;
  insert into public.txn_items (txn_id, product_id, name, unit_price, qty)
  select v_txn.id, p.id, p.name, p.price, i.qty from unnest(v_ids, v_qtys) i(product_id, qty) join public.products p on p.id = i.product_id;
  update public.products p set stock = p.stock - i.qty, updated_at = now()
  from unnest(v_ids, v_qtys) i(product_id, qty) where p.id = i.product_id;
  insert into public.stock_movements (product_id, kind, qty_delta, txn_id, operator_id)
  select i.product_id, 'sale', -i.qty, v_txn.id, v_me from unnest(v_ids, v_qtys) i(product_id, qty);
  return app_private.txn_result(v_txn);
end
$$;
