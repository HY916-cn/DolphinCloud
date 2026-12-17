-- 迁入期初余额 (PHASE-1.md §6.5, §9.3): app_private.import_openings writes one `opening` per student with an account,
-- checks the whole batch first, skips students who have an opening already, writes nothing with p_check, is not open
-- to the API, raises no risk alert, moves no cash, and the day's interest counts it with no past day corrected.
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset
select app_private.cn_date(now()) as today \gset

-- The function as postgres (dolphin import-openings), its result or {"error", "detail"}.
create function tests.openings(p_rows jsonb, p_check boolean default false) returns jsonb language plpgsql as $$
declare v_detail text;
begin
  return app_private.import_openings(p_rows, p_check);
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return jsonb_build_object('error', sqlerrm, 'detail', v_detail::jsonb);
end $$;
create function tests.ledger() returns text language sql as $$
  select string_agg(a.student_no || ' ' || a.balance || '/' || a.total_in || ' ' || (select count(*) from txns t where t.student_no = a.student_no),
    ', ' order by a.student_no) from accounts a
$$;

-- a, b normal; f frozen; g graduated; c closed; o has an opening of 30 from its account opening. All opened 5 days ago.
select tests.student(n, 0) from unnest(array['a', 'b', 'f', 'g', 'c']) n;
select tests.student('o', 30);
update students set status = 'frozen' where student_no = 'f';
update students set status = 'graduated' where student_no = 'g';
update students set status = 'closed' where student_no = 'c';
update students set opened_at = now() - interval '5 days';
update job_runs set done_to = :'today'::date - 3, last_ok = null, last_err = null where job = 'daily';
select tests.ledger() as before \gset
select count(*) as alerts from risk_alerts \gset
select app_private.currency_state(:'today') -> 'paper' as paper, app_private.currency_state(:'today') -> 'new' as new_money \gset

-- Not open to the API ------------------------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'app_private.import_openings(jsonb, boolean)', 'execute')
  and not has_function_privilege('anon', 'app_private.import_openings(jsonb, boolean)', 'execute')
  and not has_function_privilege('public', 'app_private.import_openings(jsonb, boolean)', 'execute'), 'the API cannot call import_openings');
select is(tests.err(:'teacher', $$select app_private.import_openings('[{"student_no":"a","amount":5}]')$$),
  'permission denied for function import_openings', 'not even the bank admin');

-- The whole batch is checked first ------------------------------------------------------------------------------------
select is(tests.openings('{"student_no":"a","amount":5}'), '{"error":"INVALID_INPUT","detail":{"field":"rows"}}', 'an array of rows');
select is(tests.openings(jsonb_build_array(jsonb_build_object('student_no', 'a', 'amount', 5), r)) -> 'detail', d, w)
from (values
  ('{"amount":5}'::jsonb, '{"row":2,"field":"student_no"}'::jsonb, 'no student_no'),
  ('{"student_no":" ","amount":5}', '{"row":2,"field":"student_no"}', 'a blank student_no'),
  ('{"student_no":7,"amount":5}', '{"row":2,"field":"student_no"}', 'a student_no that is not text'),
  ('{"student_no":"a","amount":6}', '{"row":2,"field":"student_no"}', 'a student twice in the batch'),
  ('{"student_no":" a ","amount":6}', '{"row":2,"field":"student_no"}', 'twice, once with spaces'),
  ('{"student_no":"b"}', '{"row":2,"field":"amount"}', 'no amount'),
  ('{"student_no":"b","amount":0}', '{"row":2,"field":"amount"}', 'an amount of 0'),
  ('{"student_no":"b","amount":-5}', '{"row":2,"field":"amount"}', 'a negative amount'),
  ('{"student_no":"b","amount":1000001}', '{"row":2,"field":"amount"}', 'more than 1,000,000'),
  ('{"student_no":"b","amount":1.5}', '{"row":2,"field":"amount"}', 'not an integer'),
  ('{"student_no":"b","amount":"5"}', '{"row":2,"field":"amount"}', 'a string'),
  ('"b,5"', '{"row":2,"field":"student_no"}', 'not an object')) x(r, d, w);
select is(tests.openings('[{"student_no":"a","amount":5},{"student_no":"nobody","amount":5}]'),
  '{"error":"STUDENT_NOT_FOUND","detail":{"row":2}}', 'a student_no that does not exist: STUDENT_NOT_FOUND');
select is(tests.openings('[{"student_no":"a","amount":5},{"student_no":"c","amount":5}]'),
  '{"error":"ACCOUNT_CLOSED","detail":{"row":2}}', 'a closed account: ACCOUNT_CLOSED');
select is(tests.openings('[{"student_no":"c","amount":5}]', true), '{"error":"ACCOUNT_CLOSED","detail":{"row":1}}',
  'the check fails as the import does');
select is(tests.ledger(), :'before', 'a rejected batch writes nothing');

-- p_check: counts, writes nothing --------------------------------------------------------------------------------------
select is(tests.openings(null, true) -> 'detail', '{"field":"rows"}', 'null rows are refused');
select is(tests.openings('[{"student_no":"a","amount":1.0e2}]', true) ->> 'total', '100', 'a whole number written as 1.0e2 is 100');
select is(tests.openings('[]', true), '{"check":true,"total":0,"skipped":0,"written":0,"skipped_student_nos":[]}', 'an empty batch');
\set rows '[{"student_no":"a","amount":120},{"student_no":"b","amount":1},{"student_no":"f","amount":1000000},{"student_no":"g","amount":45},{"student_no":"o","amount":99}]'
select is(tests.openings(:'rows', true), '{"check":true,"total":1000166,"skipped":1,"written":4,"skipped_student_nos":["o"]}',
  'the check: four to write, 1,000,166 HTB, o skipped');
select is(tests.ledger(), :'before', 'and nothing is written');
select is((select count(*)::int from audit_log where action = 'ledger.openings'), 0, 'nor logged');

-- The import ---------------------------------------------------------------------------------------------------------
select is(tests.openings(:'rows'), '{"check":false,"total":1000166,"skipped":1,"written":4,"skipped_student_nos":["o"]}',
  'the import: four written, o skipped');
select is(tests.ledger(), 'a 120/120 1, b 1/1 1, c 0/0 0, f 1000000/1000000 1, g 45/45 1, o 30/30 1',
  'balances and total_in up by the amounts; frozen and graduated accounts too; o keeps its opening of 30');
select is((select count(*)::int from txns where type = 'opening' and student_no in ('a', 'b', 'f', 'g')
    and amount = balance_delta and balance_after = amount and cash_delta = 0 and payment is null and denominations is null
    and operator_id = app_private.system_user() and device_id is null and entered_at is null and reason is null
    and status = 'normal' and app_private.cn_date(created_at) = :'today'::date), 4,
  'one opening each: no cash, by the system, dated now');
select is((select jsonb_build_object('actor', actor_id, 'target', target, 'after', after) from audit_log where action = 'ledger.openings'),
  '{"actor":null,"after":{"total":1000166,"skipped":["o"],"students":4},"target":null}', 'logged as ledger.openings, no actor');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

-- Again: written once only ------------------------------------------------------------------------------------------
select is(tests.openings(:'rows'), '{"check":false,"total":0,"skipped":5,"written":0,"skipped_student_nos":["a","b","f","g","o"]}',
  'run again, every student is skipped');
select is(tests.openings('[{"student_no":"o","amount":1},{"student_no":"a","amount":7}]', true),
  '{"check":true,"total":0,"skipped":2,"written":0,"skipped_student_nos":["o","a"]}', 'whatever the amount, in the batch''s order');
select is(tests.ledger(), 'a 120/120 1, b 1/1 1, c 0/0 0, f 1000000/1000000 1, g 45/45 1, o 30/30 1', 'nothing more is written');
-- An opening added to a balance: one a deposit has already put money in.
select tests.student('d', 0);
update accounts set balance = 8, total_in = 8 where student_no = 'd';
update students set opened_at = now() - interval '5 days' where student_no = 'd';
insert into txns (id, type, student_no, amount, balance_delta, balance_after, operator_id)
values (gen_random_uuid(), 'deposit', 'd', 8, 8, 8, :'teacher');
select is(tests.openings('[{"student_no":"d","amount":12}]') ->> 'written', '1', 'a student with a deposit already');
select is((select balance_after from txns where student_no = 'd' and type = 'opening'), 20, 'balance_after is the balance plus the amount');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

-- No alert, no cash, no new money -------------------------------------------------------------------------------------
select is((select count(*) from risk_alerts), :'alerts'::bigint, 'no risk alert');
select is(app_private.currency_state(:'today') -> 'paper', :'paper'::jsonb, 'the bank''s cash is as it was');
select is(app_private.currency_state(:'today') -> 'new', :'new_money'::jsonb, 'nor counted as new money (salary, interest, loans)');
select is((select count(*)::int from txns t where type = 'opening' and app_private.is_business(t)), 0, 'nor as business on the dashboard');

-- Interest: from today, no past day corrected ---------------------------------------------------------------------------
select is(app_private.run_daily(:'today'::date - 2) ->> 'status', 'done', 'the daily job for the day before yesterday');
select is(app_private.run_daily(:'today'::date - 1) ->> 'status', 'done', 'and yesterday');
select is((select string_agg(student_no || ' ' || (day - :'today'::date) || ' ' || balance, ', ' order by day, student_no) from interest_accruals),
  'a -2 0, b -2 0, d -2 0, o -2 0, a -1 0, b -1 0, d -1 0, o -1 0',
  'the days before count none of today''s money (frozen and graduated accrue none)');
-- run_daily for today runs tomorrow; its interest is accrue_interest's, first in run_daily.
select is(app_private.accrue_interest(:'today'), 4, 'today''s interest');
select is((select string_agg(student_no || ' ' || balance || ' ' || (centi = floor(balance * rate / 7)), ', ' order by student_no)
  from interest_accruals where day = :'today'), 'a 120 true, b 1 true, d 20 true, o 30 true', 'on the balance with the opening');
select is((select count(*)::int from interest_adjustments), 0, 'no interest correction');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

select * from finish();
rollback;
