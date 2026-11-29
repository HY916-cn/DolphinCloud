-- 理财杠杆 (PHASE-2.md §10.9, §10.10, §15): buy_wealth at 1 to 10 times; the part borrowed at the student's 周贷款利率,
-- locked, by the day of net values; the value principal + leverage × principal × (net value ÷ the one bought at − 1) −
-- interest, not below 0; 自动平仓 at 0 (exactly, and past it), never sold again nor reversed; leverage 1 as before; a
-- catch-up against every day on time; the counter, the student and the 理财 page; 冲正, 注销 and the self-check.
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset
select tests.staff('acc', 'accountant') as accountant \gset
select tests.staff('t1', 'teller') as teller \gset
select app_private.cn_date(now()) as today \gset
create function tests.start(p_day date) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  delete from wealth_days;
  delete from wealth_navs;
  set local session_replication_role = origin;
  insert into wealth_navs (product, day, nav) select p ->> 'key', p_day, 1 from jsonb_array_elements(app_private.setting('wealth_params') -> 'products') p;
end $$;
create function tests.nav(p_product text, p_day date, p_nav numeric) returns void language sql as $$
  insert into wealth_navs (product, day, change, rate, nav) values (p_product, p_day, 0, 0, p_nav)
$$;

-- 补跑 (§10.10, §13): from Sunday 2 March 2025, 沪深 300 −2% each weekday, 黄金 +0.5%. On Monday 3 March s9 buys 沪深 300
-- at 1 and at 10 times and 黄金 at 5 times; every day on time against two weeks caught up at once.
savepoint history;
select tests.start('2025-03-02');
update job_runs set done_to = '2025-03-02', last_ok = null, last_err = null;
select tests.student('s9', 1000) as s9 \gset
select app_private.start_wealth(('00000000-0000-4000-8000-00000000600' || i)::uuid, 's9', 100, p, :'teller', '2025-03-03 10:00+08', l) is not null
from (values (1, 'csi300', 1), (2, 'csi300', 10), (3, 'gold', 5)) t(i, p, l);
create function tests.closes(p_to date) returns void language sql as $$
  insert into wealth_days (product, day, change, source, params)
  select p, d::date, case p when 'csi300' then -2 when 'gold' then 0.5 else 0 end, 'tencent', '{}'
  from generate_series('2025-03-03'::date, least(p_to, '2025-03-14'), interval '1 day') d,
    unnest(array['bond', 'gold', 'csi300', 'chinext', 'hsi', 'ndx']) p
  where extract(isodow from d) <= 5
  on conflict do nothing
$$;
create function tests.state() returns text language sql as $$
  select string_agg(concat_ws(' ', h.id, h.status, h.value_centi, h.interest_centi, h.valued_to, h.closed_on, t.amount, t.reason, t.created_at,
      t.operator_id = app_private.system_user()), ', ' order by h.id)
  from wealth_holdings h left join txns t on t.id = h.close_txn
$$;
savepoint every_day;
do $$
declare d date;
begin
  for d in select generate_series('2025-03-04'::date, '2025-03-17', interval '1 day') loop
    perform tests.closes(d - 1);
    perform app_private.run_jobs(d);
  end loop;
end $$;
select tests.state() as every_day \gset
rollback to savepoint every_day;
select tests.closes('2025-03-16');
select is(app_private.run_jobs('2025-03-17') -> 'failed', 'null', 'two weeks caught up at once');
select is(tests.state(), :'every_day', 'the same values, interest and 平仓 as every day on time');
select is((select concat_ws(' ', leverage, borrowed, loan_rate, buy_nav_day) from wealth_holdings where id = '00000000-0000-4000-8000-000000006002'),
  concat_ws(' ', 10, 900, app_private.loan_rate(2, 600), '2025-03-02'), '10 times: 900 borrowed at the 周贷款利率 of 600 分, bought at 2 March''s');
select is((select concat_ws(' ', h.status, t.amount, t.balance_delta, t.created_at, t.reason) from wealth_holdings h join txns t on t.id = h.close_txn
    where h.id = '00000000-0000-4000-8000-000000006002'),
  (select concat_ws(' ', 'liquidated', 0, 0, (n.day + 1)::timestamp at time zone 'Asia/Shanghai',
     '亏完自动平仓，沪深 300，10 倍，借 900 HTB，周利率 ' || trim_scale(app_private.loan_rate(2, 600)) || '%，利息 '
     || to_char((n.day - date '2025-03-02') * floor(900 * app_private.loan_rate(2, 600) / 7) / 100.0, 'FM990.00') || ' HTB')
   from wealth_navs n where n.product = 'csi300' and n.day > '2025-03-02'
     and 100 * 100 * (10 * n.nav - 9) - (n.day - date '2025-03-02') * floor(900 * app_private.loan_rate(2, 600) / 7) <= 0
   order by n.day limit 1),
  '10 times on 沪深 300 sold by the system for 0 at the end of the first day its value came to 0');
select is((select concat_ws(' ', h.status, h.value_centi, h.interest_centi) from wealth_holdings h where h.id = '00000000-0000-4000-8000-000000006001'),
  (select concat_ws(' ', 'open', round(10000 * nav)::integer, 0) from wealth_navs where product = 'csi300' order by day desc limit 1),
  '1 time on 沪深 300 as before: principal × net value, no interest, never 平仓');
select is((select concat_ws(' ', h.status, h.value_centi, h.interest_centi) from wealth_holdings h where h.id = '00000000-0000-4000-8000-000000006003'),
  (select concat_ws(' ', 'open', round(10000 * (5 * nav - 4))::integer - (day - date '2025-03-02') * floor(400 * app_private.loan_rate(2, 600) / 7),
     (day - date '2025-03-02') * floor(400 * app_private.loan_rate(2, 600) / 7))
   from wealth_navs where product = 'gold' order by day desc limit 1),
  '5 times on 黄金: 5 × the gain, less ⌊400 × rate ÷ 7⌋ a day of net values, weekends too');
select is((select concat_ws(' ', balance - coalesce((select sum(amount) from txns where student_no = 's9' and type = 'interest'), 0), wealth_total)
    from accounts where student_no = 's9'), '700 200',
  '平仓 moves nothing in 活期; 理财本金 is the principal still open');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();
rollback to savepoint history;

-- At the counter today: each product at 1 from the day before yesterday; 沪深 300 at 1.05 yesterday.
select tests.start(:'today'::date - 2);
select tests.nav('csi300', :'today'::date - 1, 1.05);
select tests.student('s1', 1000) as s1 \gset
select tests.student('s2', 500) as s2 \gset
select tests.student('s3', 500) as s3 \gset
select app_private.credit_change('s3', -300, 'manual', '测试', null, null, now()) is not null;
select app_private.loan_rate(app_private.anchor_on(:'today'), 600) as rate \gset
select floor(900 * :'rate'::numeric / 7)::integer as daily \gset

-- 1 time: as before.
select tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006011', 's1', 'csi300', 100)$$) as one \gset
select is((:'one'::jsonb -> 'holding') - 'bought_at', jsonb_build_object('id', '00000000-0000-4000-8000-000000006011', 'product', 'csi300',
    'name', '沪深 300', 'principal', 100, 'buy_nav', 1.05, 'value_centi', 10000, 'gain_centi', 0, 'sellable_on', :'today'::date + 1,
    'status', 'open', 'closed_on', null, 'returned_centi', null, 'leverage', 1, 'borrowed', 0, 'loan_rate', null, 'interest_centi', 0,
    'daily_interest_centi', 0, 'liquidation_nav', null),
  'p_leverage left out: 1 time, nothing borrowed');
select is((select reason from txns where id = (:'one'::jsonb ->> 'id')::uuid), '沪深 300，净值 1.0500', 'and the 说明 as before');

-- 10 times.
select tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006012', 's1', 'csi300', 100, 10)$$) as ten \gset
select is(:'ten'::jsonb - 'id' - 'txn_no' - 'created_at' - 'holding',
  '{"type":"wealth_buy","amount":100,"balance_after":800,"denominations":null,"change_given":null}', '10 times: the principal alone out of 活期');
select is(concat_ws(' ', :'ten'::jsonb #>> '{holding,leverage}', :'ten'::jsonb #>> '{holding,borrowed}', :'ten'::jsonb #>> '{holding,loan_rate}',
    :'ten'::jsonb #>> '{holding,interest_centi}', :'ten'::jsonb #>> '{holding,daily_interest_centi}', :'ten'::jsonb #>> '{holding,liquidation_nav}',
    :'ten'::jsonb #>> '{holding,value_centi}'),
  concat_ws(' ', 10, 900, :'rate', 0, :'daily', '0.945000', 10000), '900 borrowed at the 周贷款利率 now; 0 at 1.05 × 9 ÷ 10');
select is((select reason from txns where id = (:'ten'::jsonb ->> 'id')::uuid),
  '沪深 300，净值 1.0500，10 倍，借 900 HTB，周利率 ' || trim_scale(:'rate'::numeric) || '%', 'the 说明 with the leverage, borrowed and rate');
select is((select concat_ws(' ', balance, wealth_total) from accounts where student_no = 's1'), '800 200', '理财本金 is the principal');
select is(tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006012', 's1', 'csi300', 100, 10)$$) ->> 'id', :'ten'::jsonb ->> 'id',
  'sent again, the same result');
select is(tests.call(:'teller', format('select buy_wealth(gen_random_uuid(), ''s1'', ''gold'', 10, %s)', l)) ->> 'detail', '{"field": "leverage"}', why)
from (values ('0', '1 or more'), ('11', 'up to 10'), ('null', 'given')) t(l, why);
select is(tests.call(:'teller', $$select buy_wealth(gen_random_uuid(), 's3', 'gold', 10, 2)$$),
  '{"error":"CREDIT_TOO_LOW","detail":"{\"score\": 300, \"min_score\": 400}"}', 'above 1 the student must be able to borrow');
select is(tests.call(:'teller', $$select buy_wealth(gen_random_uuid(), 's3', 'gold', 10, 1)$$) ->> 'type', 'wealth_buy', '1 time needs no 信用分');
savepoint loan;
select app_private.start_loan(gen_random_uuid(), 's2', 10, '测试', 'bullet', 1, 'account', :'teller', now()) is not null;
select is(tests.err(:'teller', $$select buy_wealth(gen_random_uuid(), 's2', 'gold', 10, 3)$$), 'LOAN_OUTSTANDING', 'nor with a loan not paid off');
select is(tests.call(:'teller', 'select wealth_quote(''s2'')') -> 'leverage', jsonb_build_object('max', 10, 'rate', :'rate'::numeric, 'blocked', 'LOAN_OUTSTANDING'),
  'the quote says why');
rollback to savepoint loan;
select is(tests.call(:'teller', 'select wealth_quote(''s1'')') -> 'leverage', jsonb_build_object('max', 10, 'rate', :'rate'::numeric, 'blocked', null),
  'the quote: up to 10 times at the rate now');
select is(tests.call(:'teller', 'select wealth_quote(''s3'')') -> 'leverage', '{"max": 10, "rate": null, "blocked": "CREDIT_TOO_LOW"}', 'or none');

-- Today's net value 1.1025 (+5%): 1 time +5, 10 times +50 less a day's interest.
select tests.nav('csi300', :'today', 1.1025);
select app_private.advance_wealth_navs(:'today') >= 0;
select is((select concat_ws(' ', value_centi, interest_centi) from wealth_holdings where id = '00000000-0000-4000-8000-000000006011'), '10500 0',
  '1 time: 100 × 1.1025 ÷ 1.05');
select is((select concat_ws(' ', value_centi, interest_centi) from wealth_holdings where id = '00000000-0000-4000-8000-000000006012'),
  concat_ws(' ', 15000 - :'daily'::integer, :'daily'), '10 times: 100 + 10 × 100 × 5% − one day''s ⌊900 × rate ÷ 7⌋');
select is((select h -> 'liquidation_nav' from jsonb_array_elements(tests.call(:'s1', 'select my_wealth()') -> 'holdings') h
    where h ->> 'id' = '00000000-0000-4000-8000-000000006012'),
  to_jsonb(round(1.05 * (9 * 10000 + :'daily'::integer) / 100000, 6)), 'the student reads where it comes to 0 with the interest so far');

-- 卖出 at the value, and its 冲正.
update wealth_holdings set opened_on = opened_on - 1, starts_on = starts_on - 1 where id = '00000000-0000-4000-8000-000000006012';
select tests.call(:'teller', $$select sell_wealth('00000000-0000-4000-8000-000000006012')$$) as sold \gset
select is((:'sold'::jsonb ->> 'amount')::integer, (15000 - :'daily'::integer) / 100, 'the whole HTB of the value back to 活期');
select is((select reason from txns where id = (:'sold'::jsonb ->> 'id')::uuid),
  '卖出沪深 300，盈 +' || to_char((5000 - :'daily'::integer) / 100.0, 'FM990.00') || ' HTB，10 倍，借 900 HTB，周利率 ' || trim_scale(:'rate'::numeric)
    || '%，利息 ' || to_char(:'daily'::integer / 100.0, 'FM990.00') || ' HTB',
  'the 说明 with the gain after interest, the leverage, borrowed, rate and interest');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();
select is(tests.call(:'teacher', format('select reverse_txn(gen_random_uuid(), %L, ''业务选错'')', :'sold'::jsonb ->> 'id')) ->> 'type', 'reversal',
  'the bank admin reverses a 卖出 on leverage');
select is((select concat_ws(' ', status, value_centi, interest_centi) from wealth_holdings where id = '00000000-0000-4000-8000-000000006012'),
  concat_ws(' ', 'open', 15000 - :'daily'::integer, :'daily'), 'open again at the same value and interest');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

-- 平仓: bought today at 1.1025, 10 times (s1) and, on 黄金 at 1, 10 times (s2); tomorrow 沪深 300 at exactly where the
-- value is 0 after a day's interest, 黄金 just above it; then 沪深 300 past it.
select tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006013', 's1', 'csi300', 100, 10)$$) ->> 'type';
select tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006014', 's2', 'gold', 100, 10)$$) ->> 'type';
select tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006015', 's2', 'csi300', 100, 4)$$) ->> 'type';
select concat_ws(' ', balance, wealth_total, interest_carry) as s1_before from accounts where student_no = 's1' \gset
select round(1.1025 * (9 * 10000 + :'daily'::integer) / 100000, 6) as zero \gset
select tests.nav('csi300', :'today'::date + 1, :'zero');
select tests.nav('gold', :'today'::date + 1, round(buy_nav * (9 * 10000 + (:'today'::date + 1 - buy_nav_day) * :'daily'::integer) / 100000, 6) + 0.00002)
from wealth_holdings where id = '00000000-0000-4000-8000-000000006014';
select is(app_private.liquidate_wealth(:'today'), 0, 'a holding bought after the day is not looked at');
select app_private.advance_wealth_navs(:'today'::date + 1) >= 0;
select is((select concat_ws(' ', h.status, h.value_centi, h.interest_centi, t.amount, t.operator_id = app_private.system_user(), t.created_at <= now(), t.reason)
    from wealth_holdings h join txns t on t.id = h.close_txn where h.id = '00000000-0000-4000-8000-000000006013'),
  concat_ws(' ', 'liquidated', 0, :'daily', 0, true, true, '亏完自动平仓，沪深 300，10 倍，借 900 HTB，周利率 ' || trim_scale(:'rate'::numeric)
    || '%，利息 ' || to_char(:'daily'::integer / 100.0, 'FM990.00') || ' HTB'),
  'exactly 0: sold by the system for 0 at once, whatever T+1');
select is((select concat_ws(' ', balance, wealth_total, interest_carry) from accounts where student_no = 's1'),
  (select concat_ws(' ', split_part(:'s1_before', ' ', 1), split_part(:'s1_before', ' ', 2)::integer - 100, split_part(:'s1_before', ' ', 3))),
  'nothing owed: 活期 and 零头 as they were, the principal gone from 理财本金');
select is((select concat_ws(' ', status, value_centi > 0, value_centi <= 3) from wealth_holdings where id = '00000000-0000-4000-8000-000000006014'),
  'open t t', 'just above 0 stays open');
select is((select concat_ws(' ', status, value_centi) from wealth_holdings where id = '00000000-0000-4000-8000-000000006015'),
  concat_ws(' ', 'open', greatest(0, round(10000 * (4 * :'zero'::numeric - 3 * 1.1025) / 1.1025)::integer - floor(300 * :'rate'::numeric / 7)::integer)),
  '4 times on the same day: its own value');
select tests.nav('csi300', :'today'::date + 2, 0.5);
select app_private.advance_wealth_navs(:'today'::date + 1) >= 0;
select is((select concat_ws(' ', h.status, h.value_centi, t.amount) from wealth_holdings h join txns t on t.id = h.close_txn
    where h.id = '00000000-0000-4000-8000-000000006015'), 'liquidated 0 0', 'past 0: 0, sold by the system');
select is((select concat_ws(' ', status, value_centi) from wealth_holdings where id = '00000000-0000-4000-8000-000000006011'),
  concat_ws(' ', 'open', round(10000 * 0.5 / 1.05)), '1 time never: principal × net value ÷ the one bought at');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

-- 已平仓: not sold again, not reversed, its 买入 neither; the counter and the student read it.
select is(tests.call(:'teller', $$select sell_wealth('00000000-0000-4000-8000-000000006013')$$),
  '{"error":"INVALID_INPUT","detail":"{\"field\": \"holding_id\", \"status\": \"liquidated\"}"}', '已平仓 is not sold again');
select is(tests.err(:'teacher', format('select reverse_txn(gen_random_uuid(), %L, ''业务选错'')', close_txn)), 'REVERSAL_NOT_ALLOWED',
  'nor its 平仓 reversed, by the bank admin either') from wealth_holdings where id = '00000000-0000-4000-8000-000000006013';
select is(tests.err(:'teacher', format('select reverse_txn(gen_random_uuid(), %L, ''业务选错'')', open_txn)), 'REVERSAL_NOT_ALLOWED',
  'nor its 买入') from wealth_holdings where id = '00000000-0000-4000-8000-000000006013';
select is((select h - 'bought_at' - 'loan_rate' from jsonb_array_elements(tests.call(:'s1', 'select my_wealth()') -> 'holdings') h
    where h ->> 'id' = '00000000-0000-4000-8000-000000006013'),
  jsonb_build_object('id', '00000000-0000-4000-8000-000000006013', 'product', 'csi300', 'name', '沪深 300', 'principal', 100, 'buy_nav', 1.1025,
    'value_centi', 0, 'gain_centi', -10000, 'sellable_on', :'today'::date + 1, 'status', 'liquidated', 'closed_on', :'today',
    'returned_centi', 0, 'leverage', 10, 'borrowed', 900, 'interest_centi', :'daily'::integer, 'daily_interest_centi', :'daily'::integer,
    'liquidation_nav', null),
  'the student reads it 已平仓, 0 back');
select is(tests.call(:'teller', 'select wealth_quote(''s1'')') -> 'value_centi',
  (select to_jsonb(sum(value_centi)) from wealth_holdings where student_no = 's1' and status = 'open'), 'the counter sums the open ones');

-- The 理财 page: the open ones with what is borrowed and the interest so far.
select is(tests.call(:'accountant', 'select wealth_overview()') -> 'open',
  (select jsonb_build_object('count', count(*), 'principal', sum(principal), 'value_centi', sum(value_centi), 'borrowed', sum(borrowed),
     'interest_centi', sum(interest_centi)) from wealth_holdings where status = 'open'), 'every holding open, borrowed and interest too');
select is((tests.call(:'accountant', 'select wealth_overview()') -> 'products' -> 1) - 'days' - 'missing' - 'inferred' - 'nav' - 'nav_day' - 'change' - 'waiting',
  (select jsonb_build_object('key', 'gold', 'name', '黄金', 'count', count(*), 'principal', sum(principal), 'value_centi', sum(value_centi),
     'borrowed', sum(borrowed), 'interest_centi', sum(interest_centi)) from wealth_holdings where status = 'open' and product = 'gold'),
  'and by product');

-- 注销: sold at the value (no T+1), interest and all.
select is(tests.call(:'teacher', format('select close_accounts(array[%L]::uuid[])', :'s2')) ->> 'closed', '1', '注销 s2');
select is((select concat_ws(' ', h.status, t.amount = (h.value_centi / 100), t.reason like '卖出黄金，%，10 倍，借 900 HTB，周利率 %，利息 % HTB')
    from wealth_holdings h join txns t on t.id = h.close_txn where h.id = '00000000-0000-4000-8000-000000006014'), 'redeemed t t',
  'the 黄金 on leverage sold first at its value');
select is((select concat_ws(' ', balance, wealth_total) from accounts where student_no = 's2'), '0 0', 'then the balance');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

select * from finish();
rollback;
