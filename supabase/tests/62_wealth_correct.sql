-- 更正行情 (PHASE-2.md §10.10): the fetch refuses a source with a new day beyond ±50% and the next source is used; up
-- to ±50% goes in as before. correct_wealth_day: the bank admin alone; the day, the next day's change, the net values
-- from the day and the holdings open, as if the close had been right from the start; refused (WEALTH_DAY_USED) when a
-- holding was bought or sold at a net value it changes; the log; a weekday taken as closed; 纳斯达克 100's 27 and 30
-- November 2026 as they were recorded.
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset
select tests.staff('p1', 'president') as president \gset
select tests.staff('acc', 'accountant') as accountant \gset
select tests.staff('t1', 'teller') as teller \gset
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

-- 取数: a new day beyond ±50% of the close before it refuses the whole source; ±50% and less go in.
savepoint fetched;
select tests.start('2025-03-02');
select throws_ok($$select app_private.record_wealth_days('ndx', 'tencent',
  '{"data":{"us.NDX":{"day":[["2025-03-03","1","20000"],["2025-03-04","1","20200"],["2025-03-05","1","10.20"]]}}}', tests.at('2025-03-07 06:00'))$$,
  'implausible close of ndx from tencent on 2025-03-05: 10.20 after 20200', 'a close of 纳斯达克 100 at 10.20 refuses Tencent');
select is((select count(*)::int from wealth_days), 0, 'and nothing of it is written, 4 March neither');
select is(app_private.record_wealth_days('ndx', 'eastmoney', '{"data":{"klines":["2025-03-03,20000","2025-03-04,20200","2025-03-05,20604"]}}',
  tests.at('2025-03-07 06:00')), 2, 'the next source writes both days');
select is(array(select concat_ws(' ', day, close, change, source) from wealth_days where product = 'ndx' order by day),
  array['2025-03-04 20200.0000 1.0000 eastmoney', '2025-03-05 20604.0000 2.0000 eastmoney'], 'as it sends them');
select is(app_private.record_wealth_days('ndx', 'tencent',
  '{"data":{"us.NDX":{"day":[["2025-03-04","1","20200"],["2025-03-05","1","10.20"]]}}}', tests.at('2025-03-07 06:00')), 0,
  'a wrong close of a day already recorded refuses nothing: the day is not written again');
select is(app_private.record_wealth_days(p, 'tencent', format('{"data":{"%s":{"day":[["2025-03-03","1","100"],["2025-03-04","1","%s"]]}}}', s, c)::jsonb,
  tests.at('2025-03-05 06:00')), 1, why)
from (values ('hsi', 'hkHSI', '119.99', 'up 19.99%'), ('chinext', 'sz399006', '80', 'down 20%'), ('csi300', 'sh000300', '150', 'up 50% exactly'),
  ('bond', 'sh000012', '50', 'down 50% exactly')) t(p, s, c, why);
select throws_like($$select app_private.record_wealth_days('gold', 'sina', '[{"day":"2025-03-03","close":"5"},{"day":"2025-03-04","close":"7.5005"}]',
  tests.at('2025-03-05 06:00'))$$, 'implausible close of gold from sina on 2025-03-04%', 'up 50.01% refuses the source');
select is(array(select concat_ws(' ', product, change) from wealth_days where day = '2025-03-04' and product <> 'ndx' order by product),
  array['bond -50.0000', 'chinext -20.0000', 'csi300 50.0000', 'hsi 19.9900'], 'the big days in as they were');
rollback to savepoint fetched;

-- 黄金 closes from 28 February 2025; 4 March came wrong as 5.300 (it was 5.100) and the source kept it. On Monday 3
-- March s1 buys 黄金 at 1 and at 2 times (at 2 March's net value); every day's fetch and jobs on time.
create function tests.body(p_to date, p_wrong boolean) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('day', d, 'close', case when d = '2025-03-04' and p_wrong then '5.300' else c end) order by d)
  from (values ('2025-02-28'::date, '5.000'), ('2025-03-03', '5.050'), ('2025-03-04', '5.100'), ('2025-03-05', '5.120'), ('2025-03-06', '5.080'),
    ('2025-03-07', '5.150'), ('2025-03-10', '5.200')) t(d, c)
  where d <= p_to
$$;
create function tests.days(p_from date, p_to date, p_wrong boolean) returns void language plpgsql as $$
declare d date;
begin
  for d in select generate_series(p_from, p_to, interval '1 day') loop
    perform app_private.record_wealth_days('gold', 'sina', tests.body(d - 1, p_wrong), tests.at((d - 1) || ' 16:00'));
    perform app_private.run_jobs(d);
  end loop;
end $$;
create function tests.state() returns text language sql as $$
  select (select string_agg(concat_ws(' ', day, change, rate, nav), ', ' order by day) from wealth_navs where product = 'gold')
    || ' | ' || (select string_agg(concat_ws(' ', id, status, value_centi, interest_centi, valued_to), ', ' order by id) from wealth_holdings)
$$;
select tests.student('s1', 1000) as s1 \gset
select tests.student('s2', 1000) as s2 \gset
savepoint gold_part;
select tests.start('2025-03-02');
select app_private.start_wealth(('00000000-0000-4000-8000-00000000620' || i)::uuid, 's1', 100, 'gold', :'teller', '2025-03-03 10:00+08', l) is not null
from (values (1, 1), (2, 2)) t(i, l);
savepoint gold;
select tests.days('2025-03-03', '2025-03-12', false);
select tests.state() as right_from_the_start \gset
rollback to savepoint gold;

select tests.days('2025-03-03', '2025-03-08', true);
select is((select concat_ws(' ', close, prev_close, change) from wealth_days where product = 'gold' and day = '2025-03-05'), '5.1200 5.3000 -3.3962',
  '5 March took 5.300 as the close before it');
select tests.state() as wrong \gset

-- Refused: a holding bought at 5 March's net value (and one bought before buy_nav_day was kept), a holding sold at 7
-- March's; nothing changes.
savepoint used;
select app_private.start_wealth('00000000-0000-4000-8000-000000006211', 's2', 100, 'gold', :'teller', '2025-03-05 10:00+08') is not null;
select tests.state() as bought \gset
select is(tests.call(:'teacher', $$select correct_wealth_day('gold', '2025-03-04', 5.1, null, '上交所收盘行情')$$),
  '{"error":"WEALTH_DAY_USED","detail":"{\"day\": \"2025-03-04\", \"nav_day\": \"2025-03-04\", \"product\": \"gold\", \"holdings\": 1}"}'::jsonb,
  'bought at 4 March''s net value: refused, with the first day it would change');
select is(tests.state(), :'bought', 'and nothing changed');
update wealth_holdings set buy_nav_day = null where id = '00000000-0000-4000-8000-000000006211';
select is(tests.err(:'teacher', $$select correct_wealth_day('gold', '2025-03-04', 5.1, null, '上交所收盘行情')$$), 'WEALTH_DAY_USED',
  'one bought before the day bought at was kept: found by its net value');
rollback to savepoint used;
savepoint used;
select app_private.end_wealth('00000000-0000-4000-8000-000000006201', 'redeemed', :'teller', '2025-03-08 10:00+08') is not null;
select is(tests.call(:'teacher', $$select correct_wealth_day('gold', '2025-03-04', 5.1, null, '上交所收盘行情')$$) ->> 'detail',
  '{"day": "2025-03-04", "nav_day": "2025-03-04", "product": "gold", "holdings": 1}', 'sold at 7 March''s: refused');
rollback to savepoint used;

-- Who corrects, and what.
select is(tests.err(u, $$select correct_wealth_day('gold', '2025-03-04', 5.1, null, '上交所收盘行情')$$), 'FORBIDDEN', who)
from (values (:'president'::uuid, 'not the president'), (:'accountant', 'nor the accountant'), (:'teller', 'nor a teller'), (:'s1', 'nor a student')) t(u, who);
select is(tests.call(:'teacher', format('select correct_wealth_day(%L, %L, %s, %s, %L)', p, d, c, r, n)) ->> 'detail', e, why)
from (values ('x', '2025-03-04', '5.1', 'null', 'x', '{"field": "product"}', 'a product'),
  ('gold', '2025-03-08', 'null', '1', 'x', '{"field": "day"}', 'a weekday'),
  ('gold', '2025-03-04', 'null', 'null', 'x', '{"field": "change"}', 'a close or a change'),
  ('gold', '2025-03-04', '5.1', '1', 'x', '{"field": "change"}', 'not both'),
  ('gold', '2025-03-04', '0', 'null', 'x', '{"field": "close"}', 'a close above 0'),
  ('gold', '2025-03-04', '5.00001', 'null', 'x', '{"field": "close"}', 'up to 4 decimals'),
  ('gold', '2025-03-04', '7.6', 'null', 'x', '{"field": "close"}', 'within ±50% of the close before it'),
  ('gold', '2025-03-04', 'null', '50.5', 'x', '{"field": "change"}', 'a change −50 to 50'),
  ('gold', '2025-03-04', '5.1', 'null', ' ', '{"field": "note"}', 'where it came from'),
  ('gold', '2025-03-11', 'null', '1', 'x', '{"field": "day"}', 'a day recorded or taken as closed')) t(p, d, c, r, n, e, why);
select is(tests.state(), :'wrong', 'nothing changed');

-- Corrected: 4 March 5.100, 5 March's change from it; net values and holdings as if right from the start.
select tests.call(:'teacher', $$select correct_wealth_day('gold', '2025-03-04', 5.1, null, '上交所收盘行情')$$) as corrected \gset
select is(concat_ws(' ', :'corrected'::jsonb #>> '{day,close}', :'corrected'::jsonb #>> '{day,change}', :'corrected'::jsonb #>> '{day,source}',
    :'corrected'::jsonb #>> '{day,note}', :'corrected'::jsonb #>> '{day,created_by}' = :'teacher', :'corrected'::jsonb #>> '{next,day}',
    :'corrected'::jsonb #>> '{next,prev_close}', :'corrected'::jsonb #>> '{next,change}', :'corrected'::jsonb #>> '{next,source}',
    :'corrected'::jsonb ->> 'nav_day', jsonb_array_length(:'corrected'::jsonb -> 'navs')),
  '5.1000 0.9901 manual 上交所收盘行情 t 2025-03-05 5.1000 0.3922 sina 2025-03-04 5',
  '4 March by the bank admin, 5 March from it; the net values from 4 March to 8 March changed');
select is((select array_agg(concat_ws(' ', actor_id = :'teacher', target, before ->> 'close', after ->> 'close', before ->> 'change', after ->> 'change',
    after ? 'params') order by id) from audit_log where action = 'wealth.correct'),
  array['t wealth_days:gold:2025-03-04 5.3000 5.1000 4.9505 0.9901 f', 't wealth_days:gold:2025-03-05 5.1200 5.1200 -3.3962 0.3922 f'],
  'wealth.correct logged for each day, before and after');
select tests.days('2025-03-09', '2025-03-12', true);
select is(tests.state(), :'right_from_the_start', 'the net values, values and interest to 12 March as with the right close from the start');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();
select throws_ok($$update wealth_navs set nav = 2$$, '42501', null, 'net values still change only through a correction');
select throws_ok($$delete from wealth_days$$, '42501', null, 'and 行情 too');

-- A weekday taken as closed: 恒生指数 has no 4 March, so it is 0; corrected to +1.5, it is in the net values.
savepoint inferred;
select tests.start('2025-03-02');
insert into wealth_days (product, day, change, source, params) select 'hsi', d, 1, 'tencent', '{}' from unnest(array['2025-03-03', '2025-03-05']::date[]) d;
select app_private.run_jobs('2025-03-06') -> 'failed';
select is(tests.call(:'accountant', 'select wealth_overview()') #> '{products,4,inferred}', '["2025-03-04"]', '恒生指数''s 4 March taken as closed');
select is(tests.call(:'teacher', $$select correct_wealth_day('hsi', '2025-03-04', null, 1.5, '恒生指数公司收盘行情')$$) #>> '{day,change}', '1.5000',
  'corrected with its change');
select is((select concat_ws(' ', change, rate = round(app_private.day_base(anchor + premium) + 3, 4)) from wealth_navs where product = 'hsi' and day = '2025-03-04'),
  '1.5000 t', 'in the net value of the day');
select is(tests.call(:'accountant', 'select wealth_overview()') #> '{products,4,inferred}', '[]', 'and no longer listed as taken as closed');
rollback to savepoint inferred;
rollback to savepoint gold_part;

-- 纳斯达克 100 from Friday 27 November 2026 (its net value starts there at 1): Tencent gave 27 November as 10.20 and,
-- the next day, 30 November as 10.01 after 26726.39; 30 November went in at −20%. s1 bought at 1 and at 2 times on 30
-- November at 29 November's net value.
select tests.start('2026-11-27');
insert into wealth_days (product, day, close, prev_close, change, source, params)
values ('ndx', '2026-11-27', 10.20, 26020.41, round(100 * 10.20 / 26020.41 - 100, 4), 'tencent', '{}');
select is(app_private.run_jobs('2026-11-30') -> 'failed', 'null', 'the jobs to 29 November');
select app_private.start_wealth(('00000000-0000-4000-8000-00000000622' || i)::uuid, 's1', 100, 'ndx', :'teller', '2026-11-30 10:00+08', l) is not null
from (values (1, 1), (2, 2)) t(i, l);
select throws_like($$select app_private.record_wealth_days('ndx', 'tencent',
  '{"data":{"us.NDX":{"day":[["2026-11-27","1","26726.39"],["2026-11-30","1","10.01"]]}}}', tests.at('2026-12-01 06:00'))$$,
  'implausible close of ndx from tencent on 2026-11-30%', 'that fetch is refused now');
insert into wealth_days (product, day, close, prev_close, change, source, params)
values ('ndx', '2026-11-30', 10.01, 26726.39, round(100 * 10.01 / 26726.39 - 100, 4), 'tencent', '{}');
select is(app_private.run_jobs('2026-12-01') -> 'failed', 'null', 'the jobs to 30 November');
select is((select string_agg(concat_ws(' ', day, change, rate, nav), ', ' order by day) from wealth_navs where product = 'ndx' and day in ('2026-11-29', '2026-11-30')),
  (select concat_ws(' ', '2026-11-29 0.0000', round(app_private.day_base(anchor + premium), 4), nav) from wealth_navs where product = 'ndx' and day = '2026-11-29')
  || ', 2026-11-30 -99.9625 -20.0000 ' || (select round(nav * 0.8, 6) from wealth_navs where product = 'ndx' and day = '2026-11-29'),
  '30 November at −20%');
select nav as nav29 from wealth_navs where product = 'ndx' and day = '2026-11-29' \gset

savepoint liquidated;
select app_private.start_wealth('00000000-0000-4000-8000-000000006229', 's2', 100, 'ndx', :'teller', '2026-11-29 22:00+08', 10) is not null;
select app_private.revalue_wealth();
select app_private.liquidate_wealth('2026-11-30');
select is((select status from wealth_holdings where id = '00000000-0000-4000-8000-000000006229'), 'liquidated', 'at 10 times it was 平仓 at −20%');
select throws_ok($$select app_private.correct_wealth_day('ndx', '2026-11-30', 27065.43, null, 'Nasdaq 官网收盘', app_private.system_user())$$,
  'WEALTH_DAY_USED', '平仓 at 30 November''s net value: refused, 调账 instead');
rollback to savepoint liquidated;

select app_private.correct_wealth_day('ndx', '2026-11-27', 26726.39, null, 'Nasdaq 官网收盘', app_private.system_user()) as c27 \gset
select is(concat_ws(' ', :'c27'::jsonb #>> '{day,change}', :'c27'::jsonb -> 'next' = 'null', :'c27'::jsonb ->> 'nav_day', :'c27'::jsonb -> 'navs'),
  '2.7132 t []', '27 November: its own change, no net value moves (the start; 30 November still at −20%)');
select app_private.correct_wealth_day('ndx', '2026-11-30', 27065.43, null, 'Nasdaq 官网收盘', app_private.system_user()) as c30 \gset
select is(concat_ws(' ', :'c30'::jsonb #>> '{day,change}', :'c30'::jsonb ->> 'nav_day', :'c30'::jsonb #>> '{navs,0,rate}', :'c30'::jsonb #>> '{navs,0,nav}'),
  (select concat_ws(' ', '1.2686', '2026-11-30', round(app_private.day_base(anchor + premium) + 2 * 1.2686, 4),
     round(:'nav29'::numeric * (1 + round(app_private.day_base(anchor + premium) + 2 * 1.2686, 4) / 100), 6))
   from wealth_navs where product = 'ndx' and day = '2026-11-30'),
  '30 November: +1.2686%, rate the base + 2 × 1.2686');
select is((select concat_ws(' ', actor_id = app_private.system_user(), count(*)) from audit_log where action = 'wealth.correct' and target like 'wealth_days:ndx:%'
    group by actor_id), 't 2', 'logged as the system');
select is((select string_agg(concat_ws(' ', leverage, value_centi), ', ' order by leverage) from wealth_holdings where product = 'ndx'),
  (select concat_ws(' ', 1, round(10000 * nav / :'nav29'::numeric)) || ', ' || concat_ws(' ', 2,
     round(10000 * (2 * nav - :'nav29'::numeric) / :'nav29'::numeric)::integer - floor(100 * h.loan_rate / 7)::integer)
   from wealth_navs n, wealth_holdings h where n.product = 'ndx' and n.day = '2026-11-30' and h.id = '00000000-0000-4000-8000-000000006222'),
  'the holdings open at the corrected net value: 1 time ×, 2 times 2 × the gain less a day''s interest');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

select * from finish();
rollback;
