-- 理财杠杆 (PHASE-2.md §10.10, §14.2, §15): a holding bought at a net value may be bought 1 to 10 times over. The part
-- borrowed, (leverage − 1) × principal, pays the student's 周贷款利率 of the day it was bought (as loan_quote), locked, by
-- the day as a loan (§10.4): ⌊borrowed × rate ÷ 7⌋ (0.01 HTB) for each day of net values since the one bought at, so a
-- catch-up gives what every day on time does. Value = principal + leverage × principal × (net value ÷ the one bought at
-- − 1) − interest, to 0.01 HTB, never below 0; a holding bought on leverage whose value comes to 0 is sold by the system
-- at once (已平仓, liquidated, 0 HTB), whatever T+1. Leverage 1 is the holding as before; every holding so far is that.
-- 理财本金 (wealth_total, the deposits, the ranking) stays the principal.

alter table public.wealth_holdings
  add column leverage integer not null default 1 check (leverage between 1 and 10), -- 倍数
  add column borrowed integer not null default 0,                                  -- 借来的部分（HTB）
  add column loan_rate numeric(8,4),                                                 -- 锁定的周利率（%），1 倍为空
  add column interest_centi integer not null default 0 check (interest_centi >= 0), -- 累计利息（0.01 HTB）
  add column buy_nav_day date;                                                       -- 买入净值是哪一天的（1 倍的旧理财为空）
alter table public.wealth_holdings add constraint wealth_holdings_leverage check (borrowed = (leverage - 1) * principal
  and (leverage = 1) = (loan_rate is null) and (leverage = 1 or buy_nav is not null and buy_nav_day is not null));
alter table public.wealth_holdings drop constraint wealth_holdings_status_check,
  add constraint wealth_holdings_status_check check (status in ('open', 'matured', 'redeemed', 'liquidated', 'reversed'));
-- The value and the interest that follow the net values alone are not logged.
drop trigger audit on public.wealth_holdings;
create trigger audit after insert or update or delete on public.wealth_holdings for each row
execute function app_private.audit_row('value_centi', 'valued_to', 'interest_centi');

-- A product's name.
create function app_private.wealth_name(p_product text) returns text
language sql stable security definer set search_path = '' as $$
  select p ->> 'name' from jsonb_array_elements(app_private.setting('wealth_params') -> 'products') p where p ->> 'key' = p_product
$$;

-- The interest of a holding on leverage for one day (0.01 HTB): as a loan's (§10.4), cut down.
create function app_private.wealth_day_interest(p_hold public.wealth_holdings) returns integer
language sql immutable as $$
  select case when p_hold.borrowed > 0 then floor(p_hold.borrowed * p_hold.loan_rate / 7)::integer else 0 end
$$;

-- What a transaction of a holding on leverage adds to its 说明: 「，10 倍，借 900 HTB，周利率 6.2667%」 and, with
-- p_interest, 「，利息 7.15 HTB」; nothing at leverage 1.
create function app_private.wealth_leverage_text(p_hold public.wealth_holdings, p_interest boolean) returns text
language sql immutable as $$
  select case when p_hold.leverage > 1 then '，' || p_hold.leverage || ' 倍，借 ' || p_hold.borrowed || ' HTB，周利率 '
    || trim_scale(p_hold.loan_rate) || '%'
    || case when p_interest then '，利息 ' || to_char(p_hold.interest_centi / 100.0, 'FM999999990.00') || ' HTB' else '' end
  else '' end
$$;

-- revalue_wealth as in 20261218000000_wealth_products.sql: the interest to the product's latest day of net values, then
-- the value principal × (leverage × net value − (leverage − 1) × the one bought at) ÷ the one bought at − interest, not
-- below 0 (at leverage 1: principal × net value ÷ the one bought at, as before).
create or replace function app_private.revalue_wealth(p_id uuid default null) returns void
language sql security definer set search_path = '' as $$
  update public.wealth_holdings h set interest_centi = x.interest, valued_to = x.day + 1,
    value_centi = greatest(0, round(100 * h.principal * (h.leverage * x.nav - (h.leverage - 1) * h.buy_nav) / h.buy_nav)::integer - x.interest)
  from (select o.id, n.day, n.nav, greatest(0, n.day - coalesce(o.buy_nav_day, n.day)) * app_private.wealth_day_interest(o) as interest
        from public.wealth_holdings o
          join (select distinct on (product) product, day, nav from public.wealth_navs order by product, day desc) n on n.product = o.product
        where o.status = 'open' and o.buy_nav is not null and o.valued_to <> n.day + 1 and (p_id is null or o.id = p_id)) x
  where h.id = x.id
$$;

-- 自动平仓 (§10.10): every holding on leverage open and bought by p_today whose value is 0 is sold by the system for 0
-- HTB (已平仓), at now, or at the end of p_today for a day caught up. Returns how many.
create function app_private.liquidate_wealth(p_today date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_n integer := 0;
  r record;
begin
  for r in
    select id from public.wealth_holdings where status = 'open' and leverage > 1 and value_centi = 0 and opened_on <= p_today
    order by student_no, id
  loop
    v_n := v_n + ((app_private.end_wealth(r.id, 'liquidated', app_private.system_user(),
      least(now(), (p_today + 1)::timestamp at time zone 'Asia/Shanghai'))).id is not null)::integer;
  end loop;
  return v_n;
end
$$;

-- advance_wealth_navs as in 20261218000000_wealth_products.sql, the holdings on leverage at 0 sold after the values.
create or replace function app_private.advance_wealth_navs(p_today date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_params jsonb := app_private.setting('wealth_params');
  v_weekly date := (select done_to from public.job_runs where job = 'weekly');
  v_cap numeric := (v_params ->> 'cap')::numeric;
  v_prod jsonb;
  v_last public.wealth_navs;
  v_day date;
  v_change numeric;
  v_anchor numeric;
  v_rate numeric;
  v_n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('app_private.advance_wealth_navs'));
  for v_prod in select p from jsonb_array_elements(v_params -> 'products') p loop
    select * into v_last from public.wealth_navs where product = v_prod ->> 'key' order by day desc limit 1;
    continue when not found;
    loop
      v_day := v_last.day + 1;
      exit when v_day > p_today or date_trunc('week', v_day)::date > v_weekly;
      v_change := app_private.wealth_day_change(v_prod ->> 'key', v_day);
      exit when v_change is null;
      v_anchor := app_private.anchor_on(v_day);
      v_rate := least(v_cap, greatest(-v_cap, round(app_private.day_base(v_anchor + (v_prod ->> 'premium')::numeric)
        + (v_prod ->> 'multiplier')::numeric * v_change, 4)));
      insert into public.wealth_navs (product, day, change, anchor, premium, multiplier, rate, nav)
      values (v_prod ->> 'key', v_day, v_change, v_anchor, (v_prod ->> 'premium')::numeric, (v_prod ->> 'multiplier')::numeric,
        v_rate, round(v_last.nav * (1 + v_rate / 100), 6))
      returning * into v_last;
      v_n := v_n + 1;
    end loop;
  end loop;
  perform app_private.revalue_wealth();
  perform app_private.liquidate_wealth(p_today);
  return v_n;
end
$$;

-- 买入 as in 20261218000200_wealth_interface.sql, at p_leverage (1–10): above 1, the student's 周贷款利率 now locked
-- and the 说明「黄金，净值 1.0565，10 倍，借 900 HTB，周利率 6.2667%」.
drop function app_private.start_wealth(uuid, text, integer, text, uuid, timestamptz);
create function app_private.start_wealth(p_id uuid, p_student_no text, p_amount integer, p_product text,
  p_operator uuid, p_at timestamptz, p_leverage integer default 1) returns public.wealth_holdings
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := app_private.cn_date(p_at);
  v_nav public.wealth_navs := app_private.wealth_nav_on(p_product, app_private.cn_date(p_at));
  v_txn uuid := gen_random_uuid();
  v_account public.accounts;
  v_hold public.wealth_holdings;
begin
  update public.accounts set balance = balance - p_amount, wealth_total = wealth_total + p_amount, updated_at = now()
  where student_no = p_student_no returning * into v_account;
  insert into public.wealth_holdings (id, student_no, principal, product, buy_nav, buy_nav_day, opened_on, starts_on, value_centi, valued_to,
    open_txn, leverage, borrowed, loan_rate)
  values (p_id, p_student_no, p_amount, p_product, v_nav.nav, v_nav.day, v_day, v_day + 1, 100 * p_amount, v_nav.day + 1, v_txn,
    p_leverage, (p_leverage - 1) * p_amount,
    case when p_leverage > 1 then app_private.loan_rate(app_private.anchor_on(v_day),
      (select score from public.credit_scores where student_no = p_student_no)) end)
  returning * into v_hold;
  insert into public.txns (id, type, student_no, amount, balance_delta, balance_after, reason, operator_id, device_id, wealth_id, created_at)
  values (v_txn, 'wealth_buy', p_student_no, p_amount, -p_amount, v_account.balance,
    app_private.wealth_name(p_product) || '，净值 ' || to_char(round(v_nav.nav, 4), 'FM9999990.0000')
      || app_private.wealth_leverage_text(v_hold, false),
    p_operator, app_private.request_header('x-device-id'), p_id, p_at);
  return v_hold;
end
$$;

-- 卖出, 到期 or 平仓 as in 20261218000200_wealth_interface.sql. A holding on leverage adds its leverage, borrowed, rate
-- and interest:「卖出黄金，盈 +3.24 HTB，10 倍，借 900 HTB，周利率 6.2667%，利息 7.15 HTB」; 平仓 (liquidated) says
-- 「亏完自动平仓，黄金，10 倍，…」.
create or replace function app_private.end_wealth(p_id uuid, p_status text, p_operator uuid, p_at timestamptz) returns public.txns
language plpgsql security definer set search_path = '' as $$
declare
  v_hold public.wealth_holdings;
  v_account public.accounts;
  v_paid integer;
  v_gain integer;
  v_txn public.txns;
begin
  select * into v_account from public.accounts where student_no = (select student_no from public.wealth_holdings where id = p_id) for update;
  perform app_private.revalue_wealth(p_id);
  select * into v_hold from public.wealth_holdings where id = p_id for update;
  if v_hold.status is distinct from 'open' then
    return null;
  end if;
  v_paid := (v_account.interest_carry + v_hold.value_centi) / 100;
  v_gain := v_hold.value_centi - 100 * v_hold.principal;
  update public.accounts set balance = balance + v_paid, wealth_total = wealth_total - v_hold.principal,
    interest_carry = (interest_carry + v_hold.value_centi) % 100, updated_at = now()
  where student_no = v_hold.student_no returning * into v_account;
  insert into public.txns (id, type, student_no, amount, balance_delta, balance_after, reason, operator_id, device_id, wealth_id, created_at)
  values (gen_random_uuid(), 'wealth_close', v_hold.student_no, v_paid, v_paid, v_account.balance,
    case p_status when 'liquidated' then '亏完自动平仓，' || app_private.wealth_name(v_hold.product)
    else case p_status when 'matured' then '到期' else '卖出' || app_private.wealth_name(v_hold.product) end
      || '，' || case sign(v_gain) when 0 then '持平'
        else case when v_gain > 0 then '盈 +' else '亏 −' end || to_char(abs(v_gain) / 100.0, 'FM999999990.00') || ' HTB' end end
    || app_private.wealth_leverage_text(v_hold, true),
    p_operator, app_private.request_header('x-device-id'), v_hold.id, p_at)
  returning * into v_txn;
  update public.wealth_holdings set status = p_status, close_txn = v_txn.id where id = p_id;
  -- M14 货币监控：理财的盈利计为新增发行，亏损计为回收（§9.6）
  return v_txn;
end
$$;

-- 买入 as in 20261218000200_wealth_interface.sql, with p_leverage 1 to 10 (INVALID_INPUT, field leverage); above 1 the
-- student must be able to borrow as for 放款: no loan not paid off (LOAN_OUTSTANDING, as at leverage 1) and a score
-- with a 额度 (CREDIT_TOO_LOW, {"score","min_score"}).
drop function public.buy_wealth(uuid, text, text, integer);
create function public.buy_wealth(p_id uuid, p_student_no text, p_product text, p_amount integer, p_leverage integer default 1) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller');
  v_account public.accounts;
  v_hold public.wealth_holdings;
  v_score integer;
begin
  perform app_private.forbid_president();
  v_account := app_private.lock_account(p_student_no, v_me);
  select * into v_hold from public.wealth_holdings where id = p_id;
  if found then
    return app_private.wealth_result(v_hold, v_hold.open_txn);
  end if;
  if not exists (select 1 from jsonb_array_elements(app_private.setting('wealth_params') -> 'products') p where p ->> 'key' = p_product) then
    perform app_private.fail('INVALID_INPUT', '{"field":"product"}');
  end if;
  if p_leverage is null or p_leverage not between 1 and 10 then
    perform app_private.fail('INVALID_INPUT', '{"field":"leverage"}');
  end if;
  if p_amount is null or p_amount <= 0 then
    perform app_private.fail('INVALID_AMOUNT');
  end if;
  if p_amount > v_account.balance then
    perform app_private.fail('INSUFFICIENT_BALANCE', jsonb_build_object('balance', v_account.balance, 'short', p_amount - v_account.balance));
  end if;
  if exists (select 1 from public.loans where student_no = p_student_no and status in ('active', 'overdue')) then
    perform app_private.fail('LOAN_OUTSTANDING');
  end if;
  if p_leverage > 1 then
    v_score := (select score from public.credit_scores where student_no = p_student_no);
    if app_private.credit_limit(v_score) is null then
      perform app_private.fail('CREDIT_TOO_LOW', jsonb_build_object('score', v_score,
        'min_score', (app_private.setting('credit_curve') ->> 'min_score')::integer));
    end if;
  end if;
  v_hold := app_private.start_wealth(p_id, p_student_no, p_amount, p_product, v_me, now(), p_leverage);
  return app_private.wealth_result(v_hold, v_hold.open_txn);
end
$$;
grant execute on function public.buy_wealth(uuid, text, text, integer, integer) to authenticated;

-- wealth_item as in 20261218000200_wealth_interface.sql, with leverage, borrowed, loan_rate, interest_centi, the
-- interest a day (daily_interest_centi) and, for one open on leverage, the net value at which it comes to 0 with the
-- interest so far (liquidation_nav); a holding 已平仓 has returned_centi too.
create or replace function app_private.wealth_item(p_hold public.wealth_holdings) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p_hold.id, 'product', p_hold.product, 'name', app_private.wealth_name(p_hold.product),
      'principal', p_hold.principal, 'buy_nav', p_hold.buy_nav, 'bought_at', (select created_at from public.txns where id = p_hold.open_txn),
      'value_centi', p_hold.value_centi, 'gain_centi', p_hold.value_centi - 100 * p_hold.principal, 'sellable_on', p_hold.opened_on + 1,
      'status', p_hold.status, 'closed_on', p_hold.closed_on,
      'returned_centi', case when p_hold.status in ('redeemed', 'matured', 'liquidated') then p_hold.value_centi end,
      'leverage', p_hold.leverage, 'borrowed', p_hold.borrowed, 'loan_rate', p_hold.loan_rate, 'interest_centi', p_hold.interest_centi,
      'daily_interest_centi', app_private.wealth_day_interest(p_hold),
      'liquidation_nav', case when p_hold.status = 'open' and p_hold.leverage > 1 then round(p_hold.buy_nav
        * ((p_hold.leverage - 1) * 100 * p_hold.principal + p_hold.interest_centi) / (100 * p_hold.principal * p_hold.leverage), 6) end)
    || case when p_hold.weeks is not null then jsonb_build_object('weeks', p_hold.weeks, 'tier_name', p_hold.tier_name,
      'multiplier', p_hold.multiplier, 'matures_on', p_hold.matures_on) else '{}' end
$$;

-- 柜台「理财」 as in 20261218000200_wealth_interface.sql, with leverage: {"max": 10, "rate": the student's 周贷款利率 now
-- (null: cannot borrow), "blocked": LOAN_OUTSTANDING, CREDIT_TOO_LOW or null} for buying above 1.
create or replace function public.wealth_quote(p_student_no text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller');
  v_today date := app_private.cn_date(now());
  v_student public.students;
  v_score integer := (select score from public.credit_scores where student_no = p_student_no);
begin
  select * into v_student from public.students where student_no = p_student_no;
  if not found then
    perform app_private.fail('STUDENT_NOT_FOUND');
  end if;
  if v_student.status = 'closed' then
    perform app_private.fail('STUDENT_INACTIVE', '{"status":"closed"}');
  end if;
  if v_student.user_id = v_me or exists (select 1 from public.staff_payroll where user_id = v_me and account = p_student_no) then
    perform app_private.fail('SELF_SERVICE_FORBIDDEN');
  end if;
  return (select jsonb_build_object('student_no', p_student_no, 'today', v_today, 'products', app_private.wealth_quote_products(v_today),
      'balance', a.balance, 'wealth_total', a.wealth_total,
      'leverage', jsonb_build_object('max', 10, 'rate', app_private.loan_rate(app_private.anchor_on(v_today), v_score),
        'blocked', case when exists (select 1 from public.loans where student_no = p_student_no and status in ('active', 'overdue'))
          then 'LOAN_OUTSTANDING' when app_private.credit_limit(v_score) is null then 'CREDIT_TOO_LOW' end))
    || app_private.wealth_account(p_student_no)
    from public.accounts a where a.student_no = p_student_no);
end
$$;

-- What a set of holdings open adds up to: count, principal, value, borrowed and interest so far.
create function app_private.wealth_sum(p_product text, p_term boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('count', count(*), 'principal', coalesce(sum(principal), 0), 'value_centi', coalesce(sum(value_centi), 0),
    'borrowed', coalesce(sum(borrowed), 0), 'interest_centi', coalesce(sum(interest_centi), 0))
  from public.wealth_holdings
  where status = 'open' and (p_product is null or product = p_product) and (not p_term or weeks is not null)
$$;

-- wealth_overview as in 20261220000000_wealth_late_day.sql, each sum of holdings open with borrowed and interest_centi.
create or replace function public.wealth_overview(p_before date default null, p_limit integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('accountant', 'teacher');
  v_today date := app_private.cn_date(now());
  v_before date := coalesce(p_before, app_private.cn_date(now()));
begin
  if p_limit is null or p_limit not between 1 and 366 then
    perform app_private.fail('INVALID_INPUT', '{"field":"limit"}');
  end if;
  return jsonb_build_object('params', app_private.setting('wealth_params'),
    'products', (select jsonb_agg(jsonb_build_object('key', k, 'name', p ->> 'name', 'nav', p -> 'nav', 'nav_day', p -> 'day',
        'change', p -> 'rate', 'waiting', p -> 'waiting') || app_private.wealth_sum(k, false) || jsonb_build_object(
        'missing', (select coalesce(jsonb_agg(g::date order by g), '[]')
          from generate_series((p ->> 'day')::date + 1, v_today, interval '1 day') g
          where extract(isodow from g) <= 5 and app_private.wealth_day_change(k, g::date) is null
            and app_private.wealth_ready_at(k, g::date) + interval '18 hours' <= now()),
        'inferred', (select coalesce(jsonb_agg(n.day order by n.day), '[]') from public.wealth_navs n
          where n.product = k and n.day > (p ->> 'day')::date - 30 and n.change is not null and extract(isodow from n.day) <= 5
            and not exists (select 1 from public.wealth_days w where w.product = k and w.day = n.day and w.change = n.change)),
        'days', (select jsonb_agg(jsonb_build_object('day', g.day,
            'status', case when w.day is not null then 'open' when g.day <= f.first then 'none' when x.change is not null then 'closed' else 'pending' end,
            'close', w.close, 'prev_close', w.prev_close, 'change', w.change,
            'source', case when w.day is not null then w.source when g.day <= f.first then null when x.change is not null then 'closed' end,
            'source_name', case when w.day is not null then app_private.wealth_source_name(w.source) when g.day <= f.first then null
              when x.change is not null then '休市' else '待登记' end,
            'note', w.note, 'created_by_name', pr.display_name, 'created_at', w.created_at, 'rate', n.rate, 'nav', n.nav)
            order by g.day desc)
          from (select (v_before - i)::date as day from generate_series(1, p_limit) i) g
            cross join lateral (select app_private.wealth_day_change(k, g.day) as change) x
            cross join (select min(day) as first from public.wealth_navs where product = k) f
            left join public.wealth_days w on w.product = k and w.day = g.day
            left join public.profiles pr on pr.id = w.created_by
            left join public.wealth_navs n on n.product = k and n.day = g.day)) order by i)
      from jsonb_array_elements(app_private.wealth_products(v_today)) with ordinality x(p, i), lateral (select p ->> 'key' as k) kk),
    'term', app_private.wealth_sum(null, true),
    'open', app_private.wealth_sum(null, false));
end
$$;

-- check_balances as in 20261127000100_manual_entry_functions.sql, a holding 已平仓 counted with those sold and matured.
create or replace function app_private.check_balances() returns table (kind text, key text, recorded integer, expected bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_rows jsonb;
begin
  select coalesce(jsonb_agg(r), '[]') into v_rows from (
    select 'account' as kind, a.student_no as key, a.balance as recorded, coalesce(sum(t.balance_delta), 0) as expected
    from public.accounts a left join public.txns t on t.student_no = a.student_no
    group by a.student_no, a.balance having a.balance <> coalesce(sum(t.balance_delta), 0)
    union all
    select 'product', p.id::text, p.stock, coalesce(sum(m.qty_delta), 0)
    from public.products p left join public.stock_movements m on m.product_id = p.id
    group by p.id, p.stock having p.stock <> coalesce(sum(m.qty_delta), 0)
    union all
    select 'balance_after', c.txn_no, c.balance_after, c.expected
    from (select txn_no, balance_after,
            coalesce(lag(balance_after) over (partition by student_no order by seq), 0)::bigint + balance_delta as expected
          from public.txns) c
    where c.balance_after <> c.expected
    union all
    select x.kind, x.key, x.recorded, x.expected
    from (select a.student_no, a.total_in, a.total_out, a.total_spent,
            coalesce(sum(t.amount) filter (where t.type in ('deposit', 'opening')), 0) as e_in,
            coalesce(sum(t.amount) filter (where t.type = 'withdraw'), 0) as e_out,
            coalesce(sum(t.amount) filter (where t.type = 'purchase' and t.payment = 'account'), 0) as e_spent
          from public.accounts a left join public.txns t on t.student_no = a.student_no and t.status = 'normal'
          group by a.student_no) s,
      lateral (values ('total_in', s.student_no, s.total_in, s.e_in), ('total_out', s.student_no, s.total_out, s.e_out),
                      ('total_spent', s.student_no, s.total_spent, s.e_spent)) x(kind, key, recorded, expected)
    where x.recorded <> x.expected
    union all
    select 'txn_items', t.txn_no, t.amount, coalesce(sum(i.unit_price * i.qty), 0)
    from public.txns t left join public.txn_items i on i.txn_id = t.id
    where t.type = 'purchase'
    group by t.id, t.txn_no, t.amount having t.amount <> coalesce(sum(i.unit_price * i.qty), 0)
    union all
    -- 利息累计与计息记录一致 (PHASE-2.md §14.1), 活期 and 定期
    select 'interest', a.student_no, (100 * (coalesce(p.paid, 0) + coalesce(tp.paid, 0) + coalesce(wp.paid, 0)) + a.interest_carry)::integer,
      coalesce(s.centi, 0) + coalesce(te.centi, 0) + coalesce(we.centi, 0)
    from public.accounts a
      left join (select student_no, sum(amount) as paid from public.txns where type = 'interest' group by student_no) p using (student_no)
      left join (select student_no, sum(centi) as centi from (
                   select student_no, centi from public.interest_accruals where settled_txn is not null
                   union all select student_no, centi from public.interest_adjustments where settled_txn is not null) x
                 group by student_no) s using (student_no)
      left join (select t.student_no, sum(case when t.type = 'term_close' then t.amount - d.principal else d.principal - t.amount end) as paid
                 from public.txns t join public.term_deposits d on d.id = t.term_id left join public.txns o on o.id = t.reversal_of
                 where t.type = 'term_close' or o.type = 'term_close' group by t.student_no) tp using (student_no)
      left join (select student_no, sum(interest_centi) as centi from public.term_deposits where status in ('matured', 'early')
                 group by student_no) te using (student_no)
      left join (select t.student_no, sum(case when t.type = 'wealth_close' then t.balance_delta - h.principal else h.principal + t.balance_delta end) as paid
                 from public.txns t join public.wealth_holdings h on h.id = t.wealth_id left join public.txns o on o.id = t.reversal_of
                 where t.type = 'wealth_close' or o.type = 'wealth_close' group by t.student_no) wp using (student_no)
      left join (select student_no, sum(value_centi - 100 * principal) as centi from public.wealth_holdings
                 where status in ('matured', 'redeemed', 'liquidated')
                 group by student_no) we using (student_no)
    where 100 * (coalesce(p.paid, 0) + coalesce(tp.paid, 0) + coalesce(wp.paid, 0)) + a.interest_carry
      <> coalesce(s.centi, 0) + coalesce(te.centi, 0) + coalesce(we.centi, 0)
    union all
    -- 定期本金合计与 term_deposits 一致 (§14.1)
    select 'term', a.student_no, a.term_total, coalesce(sum(d.principal) filter (where d.status = 'open'), 0)
    from public.accounts a left join public.term_deposits d using (student_no)
    group by a.student_no, a.term_total having a.term_total <> coalesce(sum(d.principal) filter (where d.status = 'open'), 0)
    union all
    -- 理财本金合计与 wealth_holdings 一致 (§14.1)
    select 'wealth', a.student_no, a.wealth_total, coalesce(sum(h.principal) filter (where h.status = 'open'), 0)
    from public.accounts a left join public.wealth_holdings h using (student_no)
    group by a.student_no, a.wealth_total having a.wealth_total <> coalesce(sum(h.principal) filter (where h.status = 'open'), 0)
    union all
    -- 贷款剩余本金与放款、还款流水一致 (§14.1)
    select 'loan', l.loan_no, l.remaining, coalesce(sum(case when t.type = 'loan' then t.amount else -p.principal end), 0)
    from public.loans l left join public.txns t on t.loan_id = l.id and t.type in ('loan', 'repay') and t.status = 'normal'
      left join public.loan_payments p on p.txn_id = t.id
    group by l.id, l.loan_no, l.remaining having l.remaining <> coalesce(sum(case when t.type = 'loan' then t.amount else -p.principal end), 0)
    union all
    select 'loan_plan', l.loan_no, l.remaining, sum(p.principal - p.paid)
    from public.loans l join public.loan_periods p on p.loan_id = l.id
    where l.status <> 'reversed'
    group by l.id, l.loan_no, l.remaining having l.remaining <> sum(p.principal - p.paid)
  ) r;
  if jsonb_array_length(v_rows) > 0 then
    perform app_private.log('check.mismatch', null, null, v_rows);
  end if;
  return query select * from jsonb_to_recordset(v_rows) as x(kind text, key text, recorded integer, expected bigint);
end
$$;
