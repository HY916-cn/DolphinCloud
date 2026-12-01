-- 2026-12-01 审查的账务与定时任务 (PHASE-2.md §4, §10.10): a weekday taken as closed and corrected moves the next day by
-- its own change once (Must #1); a payout in cash is at most 100,000 HTB and a huge one is refused at once (Must #2); a
-- catch-up of several days sells a holding on leverage on the day it came to 0 (Should #11); a 买入 is at most 1,000,000
-- HTB and a holding grown past integer is valued, sold and checked (Should #12); a retry of a 买入 id names its student
-- (Nice #22).
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset
select tests.staff('t1', 'teller') as teller \gset
select tests.staff('t2', 'teller') as teller2 \gset
select tests.student('s1', 1000) as s1 \gset
select tests.student('s2', 1000) as s2 \gset
select tests.student('s3', 2000000) as s3 \gset
create function tests.at(p text) returns timestamptz language sql as $$ select (p::timestamp) at time zone 'Asia/Shanghai' $$;
create function tests.start(p_day date) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  delete from wealth_days;
  delete from wealth_navs;
  set local session_replication_role = origin;
  insert into wealth_navs (product, day, nav) select p ->> 'key', p_day, 1 from jsonb_array_elements(app_private.setting('wealth_params') -> 'products') p;
  update job_runs set done_to = p_day, last_ok = null, last_err = null;
end $$;
create function tests.hsi() returns text language sql as $$
  select string_agg(concat_ws(' ', day, change, rate, nav), ', ' order by day) from wealth_navs where product = 'hsi'
$$;

-- Must #1. 恒生指数 closed 100 on 3 March 2025, 101.5 on 4 March and 103 on 5 March. Right from the start:
savepoint closed_day;
select tests.start('2025-03-02');
insert into wealth_days (product, day, close, prev_close, change, source, params)
values ('hsi', '2025-03-03', 100, 98, round(100 * 100 / 98.0 - 100, 4), 'tencent', '{}'),
  ('hsi', '2025-03-04', 101.5, 100, 1.5, 'tencent', '{}'),
  ('hsi', '2025-03-05', 103, 101.5, round(100 * 103 / 101.5 - 100, 4), 'tencent', '{}');
select is(app_private.run_jobs('2025-03-06') -> 'failed', 'null', 'the jobs to 5 March');
select tests.hsi() as right_from_the_start \gset
rollback to savepoint closed_day;

-- The source left out 4 March: 5 March came at +3% from 3 March's 100 and 4 March was taken as closed (0).
savepoint closed_day;
select tests.start('2025-03-02');
insert into wealth_days (product, day, close, prev_close, change, source, params)
values ('hsi', '2025-03-03', 100, 98, round(100 * 100 / 98.0 - 100, 4), 'tencent', '{}'), ('hsi', '2025-03-05', 103, 100, 3, 'tencent', '{}');
select is(app_private.run_jobs('2025-03-06') -> 'failed', 'null', 'the jobs to 5 March, 4 March taken as closed');
select isnt(tests.hsi(), :'right_from_the_start', 'the net values miss 4 March''s move');
savepoint corrected;
select tests.call(:'teacher', $$select correct_wealth_day('hsi', '2025-03-04', null, 1.5, '恒生指数公司收盘行情')$$) as c \gset
select is(concat_ws(' ', :'c'::jsonb #>> '{day,close}', :'c'::jsonb #>> '{day,prev_close}', :'c'::jsonb #>> '{day,change}',
    :'c'::jsonb #>> '{next,day}', :'c'::jsonb #>> '{next,prev_close}', :'c'::jsonb #>> '{next,change}'),
  '101.5000 100.0000 1.5000 2025-03-05 101.5000 1.4778', '4 March by its change takes the close 101.5 from 3 March''s; 5 March follows from it');
select is(tests.hsi(), :'right_from_the_start', 'the net values as if right from the start: 5 March''s move counted once');
select is((select count(*)::int from audit_log where action = 'wealth.correct'), 2, 'both days logged');
rollback to savepoint corrected;
select is(tests.call(:'teacher', $$select correct_wealth_day('hsi', '2025-03-04', 101.5, null, '恒生指数公司收盘行情')$$) #>> '{day,change}', '1.5000',
  'a close may be given for it too, the change from 3 March''s');
select is(tests.hsi(), :'right_from_the_start', 'with the same net values');
rollback to savepoint closed_day;

-- Should #11. s1 buys 恒生指数 at 10 times on Monday 3 March at 2 March's net value; the jobs ran with no close of it
-- yet, then one fetch brings 3 March (−15%: −20% that day, the holding at 0), 4 March (+15%) and 5 March at once.
savepoint catch_up;
select tests.start('2025-03-02');
select app_private.start_wealth('00000000-0000-4000-8000-000000006301', 's1', 100, 'hsi', :'teller', tests.at('2025-03-03 10:00'), 10) is not null;
select is(app_private.run_jobs('2025-03-06') -> 'failed', 'null', 'the jobs to 5 March, 恒生指数 still at 2 March');
select is(app_private.record_wealth_days('hsi', 'tencent',
  '{"data":{"hkHSI":{"day":[["2025-02-28","1","100"],["2025-03-03","1","85"],["2025-03-04","1","97.75"],["2025-03-05","1","97.75"]]}}}',
  tests.at('2025-03-06 17:00')), 3, 'three days in one fetch');
select is((select concat_ws(' ', h.status, h.value_centi, h.valued_to, t.amount, t.created_at = tests.at('2025-03-04 00:00'))
    from wealth_holdings h join txns t on t.id = h.close_txn where h.id = '00000000-0000-4000-8000-000000006301'),
  'liquidated 0 2025-03-04 0 t', '平仓 at the end of 3 March, as on time, though 5 March''s net value is above its line');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();
rollback to savepoint catch_up;

-- Should #12 and Nice #22. 黄金 at 1 from 2 March.
savepoint big;
select tests.start('2025-03-02');
select is(tests.call(:'teller', $$select buy_wealth(gen_random_uuid(), 's3', 'gold', 1000001)$$),
  '{"error":"INVALID_AMOUNT","detail":"{\"max\": 1000000}"}', 'a 买入 is at most 1,000,000 HTB');
select is(tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006311', 's3', 'gold', 1000000)$$) #>> '{holding,principal}',
  '1000000', '1,000,000 HTB goes');
select is(tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006311', 's3', 'gold', 1000000)$$) #>> '{holding,principal}',
  '1000000', 'sent again for the same student, the same');
select is(tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006311', 's2', 'gold', 100)$$),
  '{"error":"INVALID_INPUT","detail":"{\"field\": \"id\"}"}', 'sent for another student: refused, nothing of the holding shown');
select app_private.start_wealth('00000000-0000-4000-8000-000000006312', 's3', 1000000, 'gold', :'teller', tests.at('2025-03-03 10:00'), 10) is not null;
insert into wealth_navs (product, day, change, rate, nav) values ('gold', '2025-03-03', 0, 0, 3.1);
select lives_ok($$select app_private.revalue_wealth()$$, '黄金 at 3.1: the holdings are valued');
select is((select string_agg(concat_ws(' ', leverage, value_centi, value_centi + interest_centi), ', ' order by leverage) from wealth_holdings where student_no = 's3'),
  '1 310000000 310000000, 10 ' || (2200000000 - floor(9000000 * (select loan_rate from wealth_holdings where id = '00000000-0000-4000-8000-000000006312') / 7))::bigint
    || ' 2200000000', 'at 10 times past integer: 22,000,000 HTB less a day''s interest');
select is((app_private.end_wealth('00000000-0000-4000-8000-000000006312', 'redeemed', :'teller', now())).amount,
  (select (value_centi / 100)::integer from wealth_holdings where id = '00000000-0000-4000-8000-000000006312'), 'and sold for it');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();
rollback to savepoint big;

-- Must #2. t1 comes on duty with 备用金; 兑换 of a 1 HTB item paid with 100,000 notes of 10 would give 999,999 change.
insert into products (id, name, price, listed, stock) values ('00000000-0000-4000-8000-000000006321', '橡皮', 1, true, 10);
update duty set started_at = now() - interval '3 hours', ended_at = now() - interval '2 hours', txns = 0 where user_id = :'teller';
select tests.call(:'teller', $$select start_duty('{"1":20,"10":10}')$$) ->> 'id' is not null;
select clock_timestamp() as t0 \gset
select is(tests.call(:'teller', $$select purchase(gen_random_uuid(), 's1', '[{"product_id":"00000000-0000-4000-8000-000000006321","qty":1}]', 'cash',
    '{"10":100000}')$$), '{"error":"INVALID_AMOUNT","detail":"{\"max\": 100000, \"amount\": 999999}"}', 'change of 999,999 HTB: refused');
select throws_ok(format('select app_private.pay_out(%L, 1000000)', :'teller'), 'INVALID_AMOUNT', 'a payout of 1,000,000 HTB from the box: refused');
select ok(clock_timestamp() - :'t0'::timestamptz < interval '1 second', 'both at once, no notes worked out');
select is(app_private.pay_out(:'teller2', 100000), '{"10": 10000}', '100,000 HTB still goes (a duty with no 备用金: largest notes first)');
select is((select stock from products where id = '00000000-0000-4000-8000-000000006321'), 10, 'nothing sold');

select * from finish();
rollback;
