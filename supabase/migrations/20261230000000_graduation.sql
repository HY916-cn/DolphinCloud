-- 毕业 (PHASE-1.md §5.2, §6.4, §6.5): a student past the last grade of their division (小学部 六年级, 初中部 九年级)
-- graduates by the daily job; a roster may bring in students who have already graduated; a graduated or closed student
-- shows only the cohort, with no grade or class.

-- Whether the cohort is past the division's last grade in the school year that contains p_on.
create function app_private.past_division(p_division text, p_cohort integer, p_on date default app_private.cn_date(now()))
returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.grade_of(p_division, p_cohort, p_on) > case when p_division = 'junior' then 9 else 6 end
$$;

-- The grade and class a student shows: none when graduated or closed, or outside the division's grades.
create function app_private.student_grade(p_division text, p_cohort integer, p_status text,
  p_on date default app_private.cn_date(now()))
returns integer language sql stable security definer set search_path = '' as $$
  select case when p_status not in ('graduated', 'closed') and g between 1 and 9 and (g >= 7) = (p_division = 'junior') then g end
  from (select app_private.grade_of(p_division, p_cohort, p_on) as g) x
$$;
create function app_private.student_class_label(p_division text, p_cohort integer, p_class_no integer, p_status text,
  p_on date default app_private.cn_date(now()))
returns text language sql stable security definer set search_path = '' as $$
  select case when p_status not in ('graduated', 'closed') then app_private.class_label(p_division, p_cohort, p_class_no, p_on) end
$$;
revoke all on function app_private.past_division(text, integer, date) from public, anon;
revoke all on function app_private.student_grade(text, integer, text, date),
  app_private.student_class_label(text, integer, integer, text, date) from public, anon;
grant execute on function app_private.student_grade(text, integer, text, date),
  app_private.student_class_label(text, integer, integer, text, date) to authenticated;

-- grade and class_label as in 20261028000400_divisions_cohorts.sql, by the student's status: the computed fields of
-- students, and what lookup_student and deposit_ranking return.
create or replace function public.grade(p_student public.students) returns integer
language sql stable as $$ select app_private.student_grade(p_student.division, p_student.cohort, p_student.status) $$;
create or replace function public.class_label(p_student public.students) returns text
language sql stable as $$
  select app_private.student_class_label(p_student.division, p_student.cohort, p_student.class_no, p_student.status)
$$;

-- 自动毕业: normal and frozen students past their division's last grade on the next day become graduated. Run at the
-- end of p_day, so on the eve of promotion_date the leaving year graduates, and a student already past it on the first
-- run graduates then too. One system audit entry names them; the students audit trigger logs each row.
create function app_private.graduate_students(p_day date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_nos text[];
begin
  with g as (
    update public.students set status = 'graduated'
    where status in ('normal', 'frozen') and app_private.past_division(division, cohort, p_day + 1)
    returning student_no)
  select array_agg(student_no order by student_no) into v_nos from g;
  if v_nos is not null then
    perform app_private.log_system('student.graduate',
      jsonb_build_object('day', p_day, 'count', cardinality(v_nos), 'student_nos', to_jsonb(v_nos)));
  end if;
  return coalesce(cardinality(v_nos), 0);
end
$$;
revoke all on function app_private.graduate_students(date) from public, anon, authenticated;

-- run_daily as in 20261218000100_wealth_product_functions.sql, with 自动毕业 last.
create or replace function app_private.run_daily(p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_done date;
begin
  select done_to into v_done from public.job_runs where job = 'daily' for update;
  if p_day <= v_done then
    return jsonb_build_object('job', 'daily', 'day', p_day, 'status', 'skipped');
  end if;
  if p_day <> v_done + 1 or p_day >= app_private.cn_date(now()) then
    perform app_private.fail('INVALID_INPUT', jsonb_build_object('field', 'day', 'next', v_done + 1));
  end if;
  -- In this order (§13):
  perform app_private.accrue_interest(p_day);
  perform app_private.mature_term_deposits(p_day);
  perform app_private.value_wealth(p_day);
  perform app_private.mature_wealth(p_day);
  perform app_private.advance_wealth_navs(p_day);
  perform app_private.collect_loans(p_day);
  perform app_private.accrue_loans(p_day);
  perform app_private.graduate_students(p_day);
  update public.job_runs set done_to = p_day, last_ok = now(), last_err = null where job = 'daily';
  return jsonb_build_object('job', 'daily', 'day', p_day, 'status', 'done');
end
$$;

-- set_student_status as in 20261107000100_president_rights.sql: a student past their division's grades stays
-- graduated (the daily job would graduate them again).
create or replace function public.set_student_status(p_student_no text, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teacher');
begin
  perform app_private.forbid_president();
  if p_status is null or p_status not in ('normal', 'frozen', 'graduated') then
    perform app_private.fail('INVALID_INPUT', '{"field":"status"}');
  end if;
  if (select status from public.students where student_no = p_student_no) = 'closed' then
    perform app_private.fail('ACCOUNT_CLOSED');
  end if;
  if p_status <> 'graduated'
     and (select app_private.past_division(division, cohort) from public.students where student_no = p_student_no) then
    perform app_private.fail('INVALID_INPUT', '{"field":"status"}');
  end if;
  update public.students set status = p_status where student_no = p_student_no and status <> p_status;
  if not exists (select 1 from public.students where student_no = p_student_no) then
    perform app_private.fail('STUDENT_NOT_FOUND');
  end if;
  return jsonb_build_object('student_no', p_student_no, 'status', p_status);
end
$$;

-- import_roster as in 20261107000100_president_rights.sql. A cohort past the division's grades imports as graduated;
-- one not yet started is refused. An existing student whose row is past the grades graduates (normal or frozen); one
-- graduated whose row is within the grades with another division or cohort is normal again. Each new account carries
-- its status, and "graduated" counts the new accounts that are graduated.
create or replace function public.import_roster(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' set statement_timeout = '60s' as $$
declare
  v_me uuid := app_private.require_role('teacher');
  v_row jsonb;
  v_index integer := 0;
  v_no text;
  v_name text;
  v_division text;
  v_cohort integer;
  v_class integer;
  v_opening integer;
  v_past boolean;
  v_old public.students;
  v_status text;
  v_uid uuid;
  v_password text;
  v_created jsonb := '[]';
  v_updated integer := 0;
  v_graduated integer := 0;
begin
  perform app_private.forbid_president();
  if jsonb_typeof(p_rows) is distinct from 'array' then
    perform app_private.fail('INVALID_INPUT', '{"field":"rows"}');
  end if;
  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_index := v_index + 1;
    v_no := nullif(trim(v_row ->> 'student_no'), '');
    v_name := nullif(trim(v_row ->> 'name'), '');
    v_division := v_row ->> 'division';
    if coalesce(v_no, '') !~ '^[A-Za-z0-9_-]{1,32}$' or v_name is null or coalesce(v_division, '') not in ('primary', 'junior')
       or not app_private.json_int_between(v_row -> 'class_no', 1, 99) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index));
    end if;
    if not app_private.json_int_between(v_row -> 'cohort', 2000, 2100) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'cohort'));
    end if;
    v_cohort := (v_row ->> 'cohort')::integer;
    v_past := app_private.past_division(v_division, v_cohort);
    if not v_past and app_private.class_label(v_division, v_cohort, 1) is null then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'cohort'));
    end if;
    v_class := (v_row ->> 'class_no')::integer;
    if jsonb_typeof(v_row -> 'opening_balance') is distinct from 'null' and v_row ? 'opening_balance'
       and not app_private.json_int_between(v_row -> 'opening_balance', 0, 1000000) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'opening_balance'));
    end if;
    v_opening := case when jsonb_typeof(v_row -> 'opening_balance') = 'number' then (v_row ->> 'opening_balance')::integer else 0 end;

    select * into v_old from public.students where student_no = v_no;
    if found then
      v_status := case
        when v_old.status = 'closed' then v_old.status
        when v_past and v_old.status in ('normal', 'frozen') then 'graduated'
        when not v_past and v_old.status = 'graduated' and (v_old.division, v_old.cohort) is distinct from (v_division, v_cohort)
          then 'normal'
        else v_old.status end;
      update public.students set name = v_name, division = v_division, cohort = v_cohort, class_no = v_class, status = v_status
      where student_no = v_no
        and (name, division, cohort, class_no, status) is distinct from (v_name, v_division, v_cohort, v_class, v_status);
      update public.profiles set display_name = v_name where id = v_old.user_id and display_name <> v_name;
      v_updated := v_updated + 1;
      continue;
    end if;

    v_status := case when v_past then 'graduated' else 'normal' end;
    v_password := app_private.new_password('student');
    v_uid := app_private.create_login(v_no || '@student.dolphin.internal', v_password);
    insert into public.profiles (id, login_kind, login_id, display_name) values (v_uid, 'student', v_no, v_name);
    insert into public.students (student_no, user_id, name, division, cohort, class_no, status)
    values (v_no, v_uid, v_name, v_division, v_cohort, v_class, v_status);
    insert into public.accounts (student_no, balance, total_in) values (v_no, v_opening, v_opening);
    if v_opening > 0 then
      insert into public.txns (id, type, student_no, amount, balance_delta, balance_after, operator_id, device_id)
      values (gen_random_uuid(), 'opening', v_no, v_opening, v_opening, v_opening, v_me, app_private.request_header('x-device-id'));
    end if;
    v_graduated := v_graduated + case when v_past then 1 else 0 end;
    v_created := v_created || jsonb_build_object('student_no', v_no, 'name', v_name, 'division', v_division, 'cohort', v_cohort,
      'class_no', v_class, 'class_label', app_private.student_class_label(v_division, v_cohort, v_class, v_status),
      'status', v_status, 'password', v_password);
  end loop;
  perform app_private.log('roster.import', null, null,
    jsonb_build_object('created', jsonb_array_length(v_created), 'updated', v_updated, 'graduated', v_graduated));
  return jsonb_build_object('created', jsonb_array_length(v_created), 'updated', v_updated, 'graduated', v_graduated,
    'accounts', v_created);
end
$$;

-- reissue_passwords as in 20261107000100_president_rights.sql, with the class by the student's status.
create or replace function public.reissue_passwords(p_student_nos text[]) returns jsonb
language plpgsql security definer set search_path = '' set statement_timeout = '60s' as $$
declare
  v_me uuid := app_private.require_role('teacher', 'sysadmin');
  v_student record;
  v_accounts jsonb := '[]';
begin
  perform app_private.forbid_president();
  for v_student in
    select s.* from public.students s join public.profiles p on p.id = s.user_id
    where s.student_no = any(p_student_nos) and p.must_change_password
    order by s.student_no
  loop
    v_accounts := v_accounts || jsonb_build_object('student_no', v_student.student_no, 'name', v_student.name,
      'division', v_student.division, 'cohort', v_student.cohort, 'class_no', v_student.class_no,
      'class_label', app_private.student_class_label(v_student.division, v_student.cohort, v_student.class_no, v_student.status),
      'password', app_private.set_new_password(v_student.user_id));
  end loop;
  perform app_private.log('user.reissue_passwords', null, null,
    jsonb_build_object('student_nos', (select coalesce(jsonb_agg(a -> 'student_no'), '[]') from jsonb_array_elements(v_accounts) a)));
  return jsonb_build_object('accounts', v_accounts);
end
$$;

-- bank_report as in 20261220000600_offline_business_day.sql: a class row is labelled by the class (its division, cohort
-- and number), so its graduated and closed students stay in the row of their class.
create or replace function public.bank_report(p_from date, p_to date, p_division text default null, p_cohort integer default null,
  p_class_no integer default null, p_student_no text default null, p_time_from time default null, p_time_to time default null)
returns jsonb language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  v_me uuid := app_private.require_role('accountant', 'teacher');
  v_start timestamptz := p_from::timestamp at time zone 'Asia/Shanghai';
  v_end timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Shanghai';
  v_system uuid := app_private.system_user();
  v_paper jsonb;
begin
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 366 then
    perform app_private.fail('INVALID_INPUT', '{"field":"period"}');
  end if;
  if p_time_from >= p_time_to then
    perform app_private.fail('INVALID_INPUT', '{"field":"time"}');
  end if;
  v_paper := app_private.currency_state(p_to) -> 'paper';
  return (
    with scope as (
      select s.student_no, s.division, s.cohort, s.class_no, s.status, app_private.class_label(s.division, s.cohort, s.class_no) as class_label
      from public.students s
      -- Students opened by the end of the period; one with a transaction before then counts whatever opened_at says.
      where (s.opened_at < v_end or exists (select 1 from public.txns x where x.student_no = s.student_no
          and x.created_at < v_end + interval '7 days' and app_private.txn_at(x) < v_end))
        and (p_division is null or s.division = p_division) and (p_cohort is null or s.cohort = p_cohort)
        and (p_class_no is null or s.class_no = p_class_no) and (p_student_no is null or s.student_no = p_student_no)
    ),
    whole_days as (
      select * from (select x.*, app_private.txn_at(x) as at from public.txns x join scope using (student_no)
                     where x.created_at >= v_start and x.created_at < v_end + interval '7 days') x
      where x.at >= v_start and x.at < v_end
    ),
    t as (
      select * from whole_days x
      where (p_time_from is null or (x.at at time zone 'Asia/Shanghai')::time >= p_time_from)
        and (p_time_to is null or (x.at at time zone 'Asia/Shanghai')::time < p_time_to)
    ),
    live as (select * from t where status = 'normal' and type in ('deposit', 'withdraw', 'purchase')),
    opening as (
      select x.student_no, sum(x.balance_delta) as balance
      from public.txns x join scope using (student_no)
      where x.created_at < v_start + interval '7 days' and app_private.txn_at(x) < v_start group by x.student_no
    ),
    closing as (
      select x.student_no, sum(x.balance_delta) as balance
      from public.txns x join scope using (student_no)
      where x.created_at < v_end + interval '7 days' and app_private.txn_at(x) < v_end group by x.student_no
    ),
    per_student as (
      select student_no, count(*) as n,
        coalesce(sum(amount) filter (where type = 'deposit'), 0) as deposit,
        coalesce(sum(amount) filter (where type = 'withdraw'), 0) as withdraw,
        coalesce(sum(amount) filter (where type = 'purchase' and payment = 'account'), 0) as spent
      from live group by student_no
    ),
    holders as (
      select s.*, coalesce(c.balance, 0) as balance, coalesce(p.n, 0) as n, coalesce(p.deposit, 0) as deposit,
        coalesce(p.withdraw, 0) as withdraw, coalesce(p.spent, 0) as spent
      from scope s left join closing c using (student_no) left join per_student p using (student_no)
    )
    select jsonb_build_object(
      'business', (select jsonb_build_object(
        'deposit', jsonb_build_object('count', count(*) filter (where type = 'deposit'),
          'amount', coalesce(sum(amount) filter (where type = 'deposit'), 0)),
        'withdraw', jsonb_build_object('count', count(*) filter (where type = 'withdraw'),
          'amount', coalesce(sum(amount) filter (where type = 'withdraw'), 0)),
        'purchase_account', jsonb_build_object('count', count(*) filter (where type = 'purchase' and payment = 'account'),
          'amount', coalesce(sum(amount) filter (where type = 'purchase' and payment = 'account'), 0)),
        'purchase_cash', jsonb_build_object('count', count(*) filter (where type = 'purchase' and payment = 'cash'),
          'amount', coalesce(sum(amount) filter (where type = 'purchase' and payment = 'cash'), 0)),
        'students', count(distinct student_no)) from live),
      'loans', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(amount), 0)) from t
        where type = 'loan' and status = 'normal'),
      'repays', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(x.amount), 0),
          'principal', coalesce(sum(p.principal), 0), 'interest', coalesce(sum(p.interest), 0))
        from t x join public.loan_payments p on p.txn_id = x.id where x.type = 'repay' and x.status = 'normal'),
      'interest', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(amount), 0)) from t
        where type = 'interest' and status = 'normal'),
      'terms', (select jsonb_build_object(
          'open', jsonb_build_object('count', count(*) filter (where x.type = 'term_open'),
            'amount', coalesce(sum(x.amount) filter (where x.type = 'term_open'), 0)),
          'close', jsonb_build_object('count', count(*) filter (where x.type = 'term_close'),
            'amount', coalesce(sum(x.amount) filter (where x.type = 'term_close'), 0),
            'interest', coalesce(sum(x.amount - d.principal) filter (where x.type = 'term_close'), 0)))
        from t x join public.term_deposits d on d.id = x.term_id
        where x.type in ('term_open', 'term_close') and x.status = 'normal'),
      -- app_private.is_business(t), with the system user read once.
      'operations', (select jsonb_build_object('count', count(*)) from t where status = 'normal' and operator_id <> v_system
        and type in ('deposit', 'withdraw', 'purchase', 'loan', 'repay', 'term_open', 'term_close', 'wealth_buy', 'wealth_close')),
      'holdings', (select jsonb_build_object(
          'term', coalesce(sum(d.principal * case when o.type = 'term_open' then 1 else -1 end * x.sign)
            filter (where o.type in ('term_open', 'term_close')), 0),
          'wealth', coalesce(sum(w.principal * case when o.type = 'wealth_buy' then 1 else -1 end * x.sign)
            filter (where o.type in ('wealth_buy', 'wealth_close')), 0),
          'loans', coalesce(sum(case when o.type = 'loan' then o.amount else -p.principal end * x.sign)
            filter (where o.type in ('loan', 'repay')), 0))
        from (select x.*, case when x.type = 'reversal' then -1 else 1 end as sign
              from public.txns x join scope using (student_no)
              where x.created_at < v_end + interval '7 days' and app_private.txn_at(x) < v_end
                and (x.term_id is not null or x.wealth_id is not null or x.loan_id is not null or x.type = 'reversal')) x
        join public.txns o on o.id = coalesce(x.reversal_of, x.id)
        left join public.term_deposits d on d.id = o.term_id
        left join public.wealth_holdings w on w.id = o.wealth_id
        left join public.loan_payments p on p.txn_id = o.id),
      'adjust', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(balance_delta), 0)) from t
        where type = 'adjust' and status = 'normal'),
      'reversals', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(amount), 0)) from t where type = 'reversal'),
      'reversed', (select count(*) from t where status = 'reversed'),
      'openings', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(amount), 0)) from t where type = 'opening'),
      'balance', jsonb_build_object(
        'opening', (select coalesce(sum(balance), 0) from opening),
        'closing', (select coalesce(sum(balance), 0) from closing),
        'changes', (select coalesce(jsonb_object_agg(type, delta), '{}') from (
          select type, sum(balance_delta) as delta from whole_days group by type) d)),
      'cash', (select jsonb_build_object('in', coalesce(sum(cash_delta) filter (where cash_delta > 0), 0),
        'out', coalesce(-sum(cash_delta) filter (where cash_delta < 0), 0)) from t),
      'days', (select jsonb_agg(jsonb_build_object('day', g.day,
          'deposit', coalesce(d.deposit, 0), 'deposit_count', coalesce(d.deposit_count, 0),
          'withdraw', coalesce(d.withdraw, 0), 'withdraw_count', coalesce(d.withdraw_count, 0),
          'purchase', coalesce(d.purchase, 0), 'purchase_count', coalesce(d.purchase_count, 0),
          'students', coalesce(d.students, 0), 'change', coalesce(e.change, 0)) order by g.day)
        from (select generate_series(p_from, p_to, interval '1 day')::date as day) g
        left join (select app_private.cn_date(at) as day, sum(balance_delta) as change from whole_days group by 1) e using (day)
        left join (select app_private.cn_date(at) as day,
            coalesce(sum(amount) filter (where type = 'deposit'), 0) as deposit, count(*) filter (where type = 'deposit') as deposit_count,
            coalesce(sum(amount) filter (where type = 'withdraw'), 0) as withdraw, count(*) filter (where type = 'withdraw') as withdraw_count,
            coalesce(sum(amount) filter (where type = 'purchase'), 0) as purchase, count(*) filter (where type = 'purchase') as purchase_count,
            count(distinct student_no) as students
          from live group by 1) d using (day)),
      'hours', (select coalesce(jsonb_agg(jsonb_build_object('hour', h, 'count', n) order by h), '[]') from (
        select extract(hour from at at time zone 'Asia/Shanghai')::integer as h, count(*) as n from live group by 1) x),
      'tellers', (select coalesce(jsonb_agg(jsonb_build_object('name', p.display_name, 'count', x.n,
          'deposit_count', x.deposit_count, 'deposit', x.deposit, 'withdraw_count', x.withdraw_count, 'withdraw', x.withdraw,
          'purchase_count', x.purchase_count, 'purchase', x.purchase, 'reversed', x.reversed, 'reversals', x.reversals)
          order by x.n desc, p.display_name), '[]')
        from (select operator_id,
            count(*) filter (where status = 'normal' and type in ('deposit', 'withdraw', 'purchase')) as n,
            count(*) filter (where status = 'normal' and type = 'deposit') as deposit_count,
            coalesce(sum(amount) filter (where status = 'normal' and type = 'deposit'), 0) as deposit,
            count(*) filter (where status = 'normal' and type = 'withdraw') as withdraw_count,
            coalesce(sum(amount) filter (where status = 'normal' and type = 'withdraw'), 0) as withdraw,
            count(*) filter (where status = 'normal' and type = 'purchase') as purchase_count,
            coalesce(sum(amount) filter (where status = 'normal' and type = 'purchase'), 0) as purchase,
            count(*) filter (where status = 'reversed' and type <> 'opening') as reversed,
            count(*) filter (where type = 'reversal') as reversals
          from t where type <> 'opening' and operator_id <> v_system group by operator_id) x
        join public.profiles p on p.id = x.operator_id),
      'classes', (select coalesce(jsonb_agg(to_jsonb(c) order by c.division desc, c.cohort desc, c.class_no), '[]') from (
        select division, cohort, class_no, class_label, count(*) as students, count(*) filter (where n > 0) as active,
          sum(balance) as balance, sum(deposit) as deposit, sum(withdraw) as withdraw, sum(spent) as spent
        from holders group by division, cohort, class_no, class_label) c),
      'students', (select jsonb_build_object('total', count(*), 'active', count(*) filter (where n > 0),
          'normal', count(*) filter (where status = 'normal'), 'frozen', count(*) filter (where status = 'frozen'),
          'graduated', count(*) filter (where status = 'graduated'),
          'closed', count(*) filter (where status = 'closed'), 'balance', coalesce(sum(balance), 0),
          'median', coalesce(percentile_disc(0.5) within group (order by balance), 0), 'max', coalesce(max(balance), 0))
        from holders),
      'distribution', (select jsonb_agg(jsonb_build_object('label', b.label, 'count', (
          select count(*) from holders a where a.balance >= b.lo and (b.hi is null or a.balance <= b.hi))) order by b.lo)
        from (values ('0', 0, 0), ('1–19', 1, 19), ('20–49', 20, 49), ('50–99', 50, 99), ('100–199', 100, 199),
          ('200 以上', 200, null)) b(label, lo, hi)),
      'products', (select coalesce(jsonb_agg(to_jsonb(x) order by x.qty desc, x.name), '[]') from (
        select p.name, sum(i.qty) as qty, sum(i.qty * i.unit_price) as amount,
          coalesce(sum(i.qty * i.unit_price) filter (where l.payment = 'account'), 0) as account,
          coalesce(sum(i.qty * i.unit_price) filter (where l.payment = 'cash'), 0) as cash,
          case when bool_and(p.cost is not null) then sum(i.qty * p.cost) end as cost
        from live l join public.txn_items i on i.txn_id = l.id join public.products p on p.id = i.product_id
        where l.type = 'purchase' group by p.id, p.name) x),
      'stock', (select coalesce(jsonb_agg(to_jsonb(x) order by x.name), '[]') from (
        select p.name, p.price, p.cost,
          p.stock - coalesce(sum(m.qty_delta) filter (where m.created_at >= v_start), 0) as opening,
          coalesce(sum(m.qty_delta) filter (where m.kind = 'stock_in' and m.created_at >= v_start and m.created_at < v_end), 0) as stock_in,
          coalesce(-sum(m.qty_delta) filter (where m.kind = 'stock_out' and m.created_at >= v_start and m.created_at < v_end), 0) as stock_out,
          coalesce(-sum(m.qty_delta) filter (where m.kind in ('sale', 'reversal') and m.created_at >= v_start and m.created_at < v_end), 0) as sold,
          p.stock - coalesce(sum(m.qty_delta) filter (where m.created_at >= v_end), 0) as closing
        from public.products p left join public.stock_movements m on m.product_id = p.id group by p.id) x),
      'issues', jsonb_build_object(
        'batches', (select coalesce(jsonb_agg(jsonb_build_object('batch_no', m.batch_no, 'issued_on', m.on_date,
            'total', m.total + coalesce(c.total, 0), 'purpose', m.reason, 'approver', m.approver_name,
            'denominations', m.denominations, 'corrections', coalesce(c.denominations, '[]')) order by m.on_date, m.batch_no), '[]')
          from public.currency_moves m
          left join lateral (select sum(total) as total, jsonb_agg(denominations order by created_at, id) as denominations
            from public.currency_moves where corrects = m.id and on_date <= p_to) c on true
          where m.kind = 'issue' and m.on_date between p_from and p_to),
        'total', (v_paper ->> 'issued')::integer),
      'bank_cash', (v_paper ->> 'bank')::integer));
end
$$;
