-- 理财 jobs and holdings (audit 2026-12-01 Should #11, #12, #13, Nice #22; PHASE-2.md §10.10):
-- * A catch-up of several days of net values values the holdings and sells those on leverage at 0 (平仓) day by day, so
--   it gives what every day on time gives.
-- * A holding's value and interest are bigint (0.01 HTB), so a holding that grows far keeps being valued; a 买入 is at most
--   1,000,000 HTB (INVALID_AMOUNT, {"max": 1000000}), so the principal × leverage worked out in integers stays in range.
-- * The jobs lock the accounts of the holdings open, in student_no order, before the holdings, as the counter does
--   (lock_account, then the holding), so a valuation and a 卖出 or 注销 at the same moment wait instead of deadlocking.
-- * buy_wealth's retry of an id bought for another student is refused (INVALID_INPUT, field id).

alter table public.wealth_holdings alter column value_centi type bigint, alter column interest_centi type bigint;

-- Locks the accounts of every student with a holding open bought at a net value, in student_no order (as close_accounts
-- and the counter take an account before its holdings).
create function app_private.lock_wealth_accounts() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.accounts where student_no in (select student_no from public.wealth_holdings where status = 'open' and buy_nav is not null)
  order by student_no for update;
end
$$;
revoke all on function app_private.lock_wealth_accounts() from public;

-- revalue_wealth as in 20261224000000_wealth_leverage.sql, in bigint; all the holdings (p_id null) with their accounts
-- locked first.
create or replace function app_private.revalue_wealth(p_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_id is null then
    perform app_private.lock_wealth_accounts();
  end if;
  update public.wealth_holdings h set interest_centi = x.interest, valued_to = x.day + 1,
    value_centi = greatest(0, round(100 * h.principal::numeric * (h.leverage * x.nav - (h.leverage - 1) * h.buy_nav) / h.buy_nav)::bigint - x.interest)
  from (select o.id, n.day, n.nav, greatest(0, n.day - coalesce(o.buy_nav_day, n.day))::bigint * app_private.wealth_day_interest(o) as interest
        from public.wealth_holdings o
          join (select distinct on (product) product, day, nav from public.wealth_navs order by product, day desc) n on n.product = o.product
        where o.status = 'open' and o.buy_nav is not null and o.valued_to <> n.day + 1 and (p_id is null or o.id = p_id)) x
  where h.id = x.id;
end
$$;

-- advance_wealth_navs as in 20261224000000_wealth_leverage.sql, a day at a time: each day's net value of every product
-- that has one, then the holdings valued to it and those on leverage at 0 sold (平仓) at the end of that day.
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
  v_any boolean;
  v_n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('app_private.advance_wealth_navs'));
  v_day := (select min(day) + 1 from (select max(day) as day from public.wealth_navs group by product) l);
  loop
    exit when v_day is null or v_day > p_today or date_trunc('week', v_day)::date > v_weekly;
    v_any := false;
    for v_prod in select p from jsonb_array_elements(v_params -> 'products') p loop
      select * into v_last from public.wealth_navs where product = v_prod ->> 'key' order by day desc limit 1;
      continue when not found or v_last.day <> v_day - 1;
      v_change := app_private.wealth_day_change(v_prod ->> 'key', v_day);
      continue when v_change is null;
      v_anchor := app_private.anchor_on(v_day);
      v_rate := least(v_cap, greatest(-v_cap, round(app_private.day_base(v_anchor + (v_prod ->> 'premium')::numeric)
        + (v_prod ->> 'multiplier')::numeric * v_change, 4)));
      insert into public.wealth_navs (product, day, change, anchor, premium, multiplier, rate, nav)
      values (v_prod ->> 'key', v_day, v_change, v_anchor, (v_prod ->> 'premium')::numeric, (v_prod ->> 'multiplier')::numeric,
        v_rate, round(v_last.nav * (1 + v_rate / 100), 6));
      v_n := v_n + 1;
      v_any := true;
    end loop;
    if v_any then
      perform app_private.revalue_wealth();
      perform app_private.liquidate_wealth(v_day);
      v_day := v_day + 1;
    else
      -- no product went on to this day: on to the next day one of them still has to reach
      v_day := (select min(day) + 1 from (select max(day) as day from public.wealth_navs group by product) l where day >= v_day);
    end if;
  end loop;
  perform app_private.revalue_wealth();
  perform app_private.liquidate_wealth(p_today);
  return v_n;
end
$$;

-- end_wealth as in 20261224000000_wealth_leverage.sql, the gain in bigint.
create or replace function app_private.end_wealth(p_id uuid, p_status text, p_operator uuid, p_at timestamptz) returns public.txns
language plpgsql security definer set search_path = '' as $$
declare
  v_hold public.wealth_holdings;
  v_account public.accounts;
  v_paid integer;
  v_gain bigint;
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

-- 买入 as in 20261224000000_wealth_leverage.sql: at most 1,000,000 HTB (INVALID_AMOUNT, {"max": 1000000}); a retry of an id
-- bought for another student is refused (INVALID_INPUT, {"field": "id"}).
create or replace function public.buy_wealth(p_id uuid, p_student_no text, p_product text, p_amount integer, p_leverage integer default 1) returns jsonb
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
    if v_hold.student_no <> p_student_no then
      perform app_private.fail('INVALID_INPUT', '{"field":"id"}');
    end if;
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
  if p_amount > 1000000 then
    perform app_private.fail('INVALID_AMOUNT', '{"max":1000000}');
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

-- check_balances as in 20261224000000_wealth_leverage.sql, recorded in bigint (a 理财 gain may take the interest past
-- integer).
drop function app_private.check_balances();
create function app_private.check_balances() returns table (kind text, key text, recorded bigint, expected bigint)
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
    select 'interest', a.student_no, (100 * (coalesce(p.paid, 0) + coalesce(tp.paid, 0) + coalesce(wp.paid, 0)) + a.interest_carry)::bigint,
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
  return query select * from jsonb_to_recordset(v_rows) as x(kind text, key text, recorded bigint, expected bigint);
end
$$;

