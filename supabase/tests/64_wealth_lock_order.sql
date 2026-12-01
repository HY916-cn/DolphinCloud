-- 估值与柜台同时 (PHASE-2.md §10.10, 2026-12-01 审查 Should #13): the jobs lock the accounts of the holdings open before
-- the holdings, as the counter does (the account, then the holding), so a valuation that 平仓 a holding while the counter
-- holds its account waits for it instead of deadlocking. The calls run in their own sessions (dblink), so this file
-- commits its fixtures and removes them at the end.
\ir helpers/setup.psql
create extension dblink with schema tests;

select dblink_connect('setup', 'dbname=postgres user=postgres');
select dblink_exec('setup', $$
  do $do$
  declare
    v_teller uuid := app_private.create_login('lock-teller@staff.dolphin.internal', 'test-password');
    v_user uuid := app_private.create_login('lock-w@student.dolphin.internal', '123456');
    v_nav public.wealth_navs;
  begin
    insert into profiles (id, login_kind, login_id, display_name, must_change_password)
    values (v_teller, 'staff', 'lock-teller', 'lock-teller', false), (v_user, 'student', 'lock-w', 'lock-w', false);
    insert into user_roles values (v_teller, 'teller');
    insert into duty (user_id) values (v_teller);
    insert into students (student_no, user_id, name, division, cohort, class_no)
    values ('lock-w', v_user, 'lock-w', 'primary', app_private.grade_of('primary', 0) - 4, 1);
    insert into accounts (student_no, balance, total_in) values ('lock-w', 100, 100);
    insert into txns (id, type, student_no, amount, balance_delta, balance_after, operator_id)
    values (gen_random_uuid(), 'opening', 'lock-w', 100, 100, 100, v_teller);
    -- 10 times 恒生指数 at its latest net value; the next day 20% below it, where the holding comes to 0.
    perform app_private.start_wealth('00000000-0000-4000-8000-000000006401', 'lock-w', 100, 'hsi', v_teller, now(), 10);
    select * into v_nav from wealth_navs where product = 'hsi' order by day desc limit 1;
    insert into wealth_navs (product, day, change, rate, nav) values ('hsi', v_nav.day + 1, 0, -20, round(v_nav.nav * 0.8, 6));
  end
  $do$
$$);
select id as teller from profiles where login_id = 'lock-teller' \gset
select user_id as w from students where student_no = 'lock-w' \gset
select max(day) as nav_day from wealth_navs where product = 'hsi' \gset

select dblink_connect(c, 'dbname=postgres user=postgres') from unnest(array['counter', 'job']) c;
-- The counter holds the account (as lock_account), the valuation starts, then the counter takes the holding (as a 卖出).
select dblink_exec('counter', 'begin');
select * from dblink('counter', $$select balance from accounts where student_no = 'lock-w' for update$$) as t(balance int);
select dblink_send_query('job', $$select app_private.liquidate_wealth(app_private.cn_date(now())) from (select app_private.revalue_wealth() offset 0) x$$);
select pg_sleep(0.3);
select is((select status from dblink('counter', $$select status from wealth_holdings where id = '00000000-0000-4000-8000-000000006401' for update$$, false)
    as t(status text)), 'open', 'the counter takes the holding at once: the valuation waits for the account and holds nothing yet');
select is(dblink_error_message('counter'), 'OK', 'no deadlock on the counter''s side');
select dblink_exec('counter', 'commit');
select is((select n from dblink_get_result('job', false) as t(n int)), 1, 'then the valuation goes on and 平仓 the holding');
select is(dblink_error_message('job'), 'OK', 'no deadlock on the job''s side');
select count(*) from dblink_get_result('job', false) as t(n int);  -- the connection ready again
select is((select status from wealth_holdings where id = '00000000-0000-4000-8000-000000006401'), 'liquidated', '已平仓');

select dblink_disconnect(c) from unnest(array['counter', 'job']) c;
select dblink_exec('setup', format($$
  set session_replication_role = replica;
  delete from wealth_navs where product = 'hsi' and day = %3$L;
  delete from wealth_holdings where student_no = 'lock-w';
  delete from risk_alerts where student_no = 'lock-w' or staff_id = %1$L;
  delete from txns where student_no = 'lock-w';
  delete from credit_events where student_no = 'lock-w';
  delete from credit_scores where student_no = 'lock-w';
  delete from accounts where student_no = 'lock-w';
  delete from students where student_no = 'lock-w';
  delete from staff_payroll where user_id in (%1$L, %2$L);
  delete from duty where user_id = %1$L;
  delete from user_roles where user_id = %1$L;
  delete from profiles where id in (%1$L, %2$L);
  delete from auth.users where id in (%1$L, %2$L);
  delete from audit_log where at >= %4$L;
$$, :'teller', :'w', :'nav_day', now()));
select dblink_disconnect('setup');

select * from finish();
rollback;
