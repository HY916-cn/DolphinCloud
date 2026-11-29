-- 贷款期限 (PHASE-2.md §10.3, §10.4): a new loan runs 2, 4, 12, 24 or 48 weeks, in as many weekly periods or all at
-- once; the loans paid out before keep the 1–8 they were given. Equal principal puts the remainder one HTB each on the
-- last periods, at 放款 and when paying more spreads what is left again, so no period carries much more than another.
-- loan_preview adds each period's amount (principal and estimated interest) and the plan's totals.

alter table public.loans drop constraint loans_periods_check,
  add constraint loans_periods_check check (periods between 1 and 48);

-- The lengths a new loan may have, in weeks (a bullet loan) or weekly periods (an installment loan).
create function app_private.loan_lengths() returns integer[]
language sql immutable as $$
  select '{2,4,12,24,48}'::integer[]
$$;

create function app_private.check_loan_length(p_periods integer) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_periods is null or not p_periods = any(app_private.loan_lengths()) then
    perform app_private.fail('INVALID_INPUT', jsonb_build_object('field', 'periods', 'options', to_jsonb(app_private.loan_lengths())));
  end if;
end
$$;

-- Period p_k of p_n's share of p_total: the same whole HTB each, the last p_total % p_n periods 1 HTB more.
create function app_private.even_share(p_total integer, p_n integer, p_k integer) returns integer
language sql immutable as $$
  select p_total / p_n + case when p_k > p_n - p_total % p_n then 1 else 0 end
$$;

-- start_loan as in 20261119000100_loans.sql, the principal by even_share and the cash from the cash box (pay_out).
create or replace function app_private.start_loan(p_id uuid, p_student_no text, p_amount integer, p_purpose text, p_plan text,
  p_periods integer, p_via text, p_operator uuid, p_at timestamptz) returns public.loans
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := app_private.cn_date(p_at);
  v_due date := app_private.cn_date(p_at) + 7 * p_periods;
  v_score integer := (select score from public.credit_scores where student_no = p_student_no);
  v_txn uuid := gen_random_uuid();
  v_account public.accounts;
  v_loan public.loans;
begin
  insert into public.loans (id, loan_no, student_no, principal, remaining, rate, score, plan, periods, purpose, disbursed_via,
    loan_txn, opened_on, operator_id)
  values (p_id, 'DK' || to_char(v_day, 'YYMMDD') || (select lpad(n::text, greatest(length(n::text), 4), '0') from nextval('public.loans_no_seq') n),
    p_student_no, p_amount, p_amount, app_private.loan_rate(app_private.anchor_on(v_day), v_score), v_score, p_plan, p_periods,
    p_purpose, p_via, v_txn, v_day, p_operator)
  returning * into v_loan;
  insert into public.loan_periods (loan_id, seq, due_on, principal)
  select p_id, k, v_day + 7 * k, app_private.even_share(p_amount, p_periods, k)
  from generate_series(1, p_periods) k where p_plan = 'installment'
  union all
  select p_id, 1, v_due, p_amount where p_plan = 'bullet';
  update public.accounts set balance = balance + case when p_via = 'account' then p_amount else 0 end, updated_at = now()
  where student_no = p_student_no returning * into v_account;
  insert into public.txns (id, type, student_no, amount, balance_delta, balance_after, cash_delta, payment, denominations, reason,
    operator_id, device_id, loan_id, created_at)
  values (v_txn, 'loan', p_student_no, p_amount, case when p_via = 'account' then p_amount else 0 end, v_account.balance,
    case when p_via = 'cash' then -p_amount else 0 end, p_via, case when p_via = 'cash' then app_private.pay_out(p_operator, p_amount) end,
    case p_plan when 'installment' then '分 ' || p_periods || ' 期' else '一次还清 ' || p_periods || ' 周' end || '，用途：' || p_purpose,
    p_operator, app_private.request_header('x-device-id'), p_id, p_at);
  return v_loan;
end
$$;

-- pay_loan as in 20261220000300_loan_on_time_credit.sql, paying more spreading what is left by even_share.
create or replace function app_private.pay_loan(p_loan_id uuid, p_txn_id uuid, p_amount integer, p_via text, p_denominations jsonb,
  p_operator uuid, p_at timestamptz, p_day date, p_auto boolean, p_note text) returns public.txns
language plpgsql security definer set search_path = '' as $$
declare
  v_loan public.loans;
  v_account public.accounts;
  v_closing boolean;
  v_interest integer;
  v_principal integer;
  v_before jsonb;
  v_left integer;
  v_fill integer;
  v_n integer;
  v_total integer;
  v_txn public.txns;
  p record;
begin
  select * into v_account from public.accounts where student_no = (select student_no from public.loans where id = p_loan_id) for update;
  select * into v_loan from public.loans where id = p_loan_id for update;
  v_closing := p_amount = v_loan.remaining + ceil(v_loan.interest_centi / 100.0);
  v_interest := case when v_closing then ceil(v_loan.interest_centi / 100.0)::integer else least(p_amount, v_loan.interest_centi / 100) end;
  v_principal := p_amount - v_interest;
  v_before := jsonb_build_object('interest_centi', v_loan.interest_centi, 'periods',
    (select jsonb_agg(jsonb_build_object('seq', seq, 'principal', principal, 'paid', paid) order by seq)
     from public.loan_periods where loan_id = p_loan_id));
  v_left := v_principal;
  for p in select * from public.loan_periods where loan_id = p_loan_id and paid < principal order by seq for update loop
    exit when v_left = 0;
    v_fill := least(v_left, p.principal - p.paid);
    update public.loan_periods set paid = paid + v_fill where loan_id = p_loan_id and seq = p.seq;
    v_left := v_left - v_fill;
    if v_fill = p.principal - p.paid and p_day <= p.due_on and p_day >= p.due_on - 7 and p_day > v_loan.opened_on
       and v_loan.terminated_at is null then
      perform app_private.credit_change(v_loan.student_no, null, 'repay_on_time',
        '按时还清贷款 ' || v_loan.loan_no || ' 第 ' || p.seq || ' 期', 'loans:' || p_loan_id || ':' || p.seq, null, p_at);
    end if;
    if v_left > 0 and p.due_on > p_day and not v_closing then
      -- 多还: off the periods after this one, the principal they still ask for spread over them again
      select count(*), sum(principal) - v_left into v_n, v_total
      from public.loan_periods where loan_id = p_loan_id and seq > p.seq;
      update public.loan_periods l set principal = app_private.even_share(v_total, v_n, x.k)
      from (select seq, row_number() over (order by seq)::integer as k from public.loan_periods
            where loan_id = p_loan_id and seq > p.seq) x
      where l.loan_id = p_loan_id and l.seq = x.seq;
      v_left := 0;
    end if;
  end loop;

  update public.loans set remaining = remaining - v_principal,
    interest_centi = case when v_closing then 0 else interest_centi - 100 * v_interest end,
    status = case when v_closing then 'closed'
      when exists (select 1 from public.loan_periods where loan_id = p_loan_id and paid < principal and overdue_at is not null) then 'overdue'
      else 'active' end,
    closed_on = case when v_closing then p_day end
  where id = p_loan_id returning * into v_loan;
  update public.accounts set balance = balance - case when p_via = 'account' then p_amount else 0 end, updated_at = now()
  where student_no = v_loan.student_no returning * into v_account;
  insert into public.txns (id, type, student_no, amount, balance_delta, balance_after, cash_delta, payment, denominations, reason,
    operator_id, device_id, loan_id, created_at)
  values (coalesce(p_txn_id, gen_random_uuid()), 'repay', v_loan.student_no, p_amount,
    case when p_via = 'account' then -p_amount else 0 end, v_account.balance, case when p_via = 'cash' then p_amount else 0 end,
    p_via, p_denominations, coalesce(p_note || '，', '') || '利息 ' || v_interest || ' HTB，本金 ' || v_principal || ' HTB',
    p_operator, app_private.request_header('x-device-id'), p_loan_id, p_at)
  returning * into v_txn;
  insert into public.loan_payments (txn_id, loan_id, interest, principal, auto, before)
  values (v_txn.id, p_loan_id, v_interest, v_principal, p_auto, v_before);

  if v_closing and v_loan.terminated_at is null and p_day >= v_loan.opened_on + 7
     and p_day < (select max(due_on) from public.loan_periods where loan_id = p_loan_id)
     and not exists (select 1 from public.loan_periods where loan_id = p_loan_id and overdue_at is not null) then
    perform app_private.credit_change(v_loan.student_no, null, 'repay_early', '提前还清贷款 ' || v_loan.loan_no,
      'loans:' || p_loan_id, null, p_at);
  end if;
  return v_txn;
end
$$;

-- loan_estimate as in 20261119000100_loans.sql, the principal by even_share.
create or replace function app_private.loan_estimate(p_amount integer, p_plan text, p_periods integer, p_rate numeric, p_day date)
returns jsonb language plpgsql immutable as $$
declare
  v_n integer := case when p_plan = 'installment' then p_periods else 1 end;
  v_left integer := p_amount;
  v_centi integer := 0;
  v_accrued integer;
  v_principal integer;
  v_interest integer;
  v_out jsonb := '[]';
begin
  for k in 1 .. v_n loop
    v_principal := case when p_plan = 'installment' then app_private.even_share(p_amount, p_periods, k) else p_amount end;
    v_accrued := (case when p_plan = 'installment' then 7 else 7 * p_periods end) * floor(v_left * p_rate / 7)::integer;
    v_centi := v_centi + v_accrued;
    v_interest := case when k = v_n then ceil(v_centi / 100.0)::integer else v_centi / 100 end;
    v_centi := v_centi - 100 * v_interest;
    v_left := v_left - v_principal;
    v_out := v_out || jsonb_build_object('seq', k, 'due_on', p_day + 7 * case when p_plan = 'installment' then k else p_periods end,
      'principal', v_principal, 'interest_centi', v_accrued, 'interest', v_interest);
  end loop;
  return v_out;
end
$$;

-- The counter's 贷款 panel as in 20261129000000_no_holidays.sql: periods lists the lengths a new loan may have, and
-- max_weeks and max_periods are the longest of them.
create or replace function public.loan_quote(p_student_no text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller');
  v_today date := app_private.cn_date(now());
  v_term public.terms := app_private.current_term(v_today);
  v_student public.students := app_private.loan_student(p_student_no, v_me);
  v_score integer := (select score from public.credit_scores where student_no = p_student_no);
  v_rate numeric := app_private.loan_rate(app_private.anchor_on(v_today), v_score);
  v_open uuid := (select id from public.loans where student_no = p_student_no and status in ('active', 'overdue'));
  v_max integer := (select max(n) from unnest(app_private.loan_lengths()) n);
begin
  return (select jsonb_build_object('student_no', p_student_no, 'score', v_score, 'limit', app_private.credit_limit(v_score),
      'rate', v_rate, 'penalty_rate', app_private.penalty_rate(v_rate), 'periods', to_jsonb(app_private.loan_lengths()),
      'max_weeks', v_max, 'max_periods', v_max,
      'term', case when v_term.id is not null then jsonb_build_object('id', v_term.id, 'name', v_term.name, 'ends_on', v_term.ends_on) end,
      'balance', a.balance,
      'blocked', case when v_student.status <> 'normal' then 'STUDENT_INACTIVE'
        when v_open is not null then 'LOAN_OUTSTANDING' when v_rate is null then 'CREDIT_TOO_LOW' end,
      'loan', app_private.loan_json(v_open))
    from public.accounts a where a.student_no = p_student_no);
end
$$;

-- The counter's plan of a new loan as in 20261119000100_loans.sql, a length from loan_lengths, each period with amount
-- (its principal and estimated interest), and in all: principal, interest, interest_centi, total (principal and
-- interest) and last_due_on.
create or replace function public.loan_preview(p_student_no text, p_amount integer, p_plan text, p_periods integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller');
  v_today date := app_private.cn_date(now());
  v_rate numeric;
  v_plan jsonb;
begin
  perform app_private.loan_student(p_student_no, v_me);
  if p_plan is null or p_plan not in ('installment', 'bullet') then
    perform app_private.fail('INVALID_INPUT', '{"field":"plan"}');
  end if;
  perform app_private.check_loan_length(p_periods);
  if p_amount is null or p_amount <= 0 then
    perform app_private.fail('INVALID_AMOUNT');
  end if;
  v_rate := app_private.loan_rate(app_private.anchor_on(v_today), (select score from public.credit_scores where student_no = p_student_no));
  if v_rate is null then
    perform app_private.fail('CREDIT_TOO_LOW', jsonb_build_object('score', (select score from public.credit_scores where student_no = p_student_no),
      'min_score', (app_private.setting('credit_curve') ->> 'min_score')::integer));
  end if;
  v_plan := (select jsonb_agg(e || jsonb_build_object('amount', (e ->> 'principal')::integer + (e ->> 'interest')::integer) order by (e ->> 'seq')::integer)
    from jsonb_array_elements(app_private.loan_estimate(p_amount, p_plan, p_periods, v_rate, v_today)) e);
  return jsonb_build_object('rate', v_rate, 'penalty_rate', app_private.penalty_rate(v_rate), 'schedule', v_plan,
    'principal', p_amount,
    'interest', (select sum((e ->> 'interest')::integer) from jsonb_array_elements(v_plan) e),
    'interest_centi', (select sum((e ->> 'interest_centi')::integer) from jsonb_array_elements(v_plan) e),
    'total', (select sum((e ->> 'amount')::integer) from jsonb_array_elements(v_plan) e),
    'last_due_on', v_plan -> -1 -> 'due_on');
end
$$;

-- 放款 as in 20261129000000_no_holidays.sql, a length from loan_lengths.
create or replace function public.open_loan(p_id uuid, p_student_no text, p_amount integer, p_purpose text, p_plan text,
  p_periods integer, p_via text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller');
  v_account public.accounts;
  v_score integer;
  v_limit integer;
  v_loan public.loans;
begin
  perform app_private.forbid_president();
  v_account := app_private.lock_account(p_student_no, v_me);
  select * into v_loan from public.loans where id = p_id;
  if found then
    return app_private.loan_result(v_loan.id, v_loan.loan_txn);
  end if;
  if p_plan is null or p_plan not in ('installment', 'bullet') then
    perform app_private.fail('INVALID_INPUT', '{"field":"plan"}');
  end if;
  perform app_private.check_loan_length(p_periods);
  if p_via is null or p_via not in ('account', 'cash') then
    perform app_private.fail('INVALID_INPUT', '{"field":"via"}');
  end if;
  if nullif(trim(p_purpose), '') is null or char_length(trim(p_purpose)) > 30 then
    perform app_private.fail('INVALID_INPUT', '{"field":"purpose"}');
  end if;
  if exists (select 1 from public.loans where student_no = p_student_no and status in ('active', 'overdue')) then
    perform app_private.fail('LOAN_OUTSTANDING');
  end if;
  v_score := (select score from public.credit_scores where student_no = p_student_no);
  v_limit := app_private.credit_limit(v_score);
  if v_limit is null then
    perform app_private.fail('CREDIT_TOO_LOW', jsonb_build_object('score', v_score,
      'min_score', (app_private.setting('credit_curve') ->> 'min_score')::integer));
  end if;
  if p_amount is null or p_amount <= 0 then
    perform app_private.fail('INVALID_AMOUNT');
  end if;
  if p_amount > v_limit then
    perform app_private.fail('OVER_CREDIT_LIMIT', jsonb_build_object('limit', v_limit));
  end if;
  v_loan := app_private.start_loan(p_id, p_student_no, p_amount, trim(p_purpose), p_plan, p_periods, p_via, v_me, now());
  -- M13 风险提醒 loan_large：超过 risk_rules 的金额，或信用分低于 600（对象 loans:<id>；「终止」提前到期）
  return app_private.loan_result(p_id, v_loan.loan_txn);
end
$$;
