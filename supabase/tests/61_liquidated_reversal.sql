-- 冲正已平仓的理财 (PHASE-2.md §10.9, §10.10): the 买入 and the 平仓 of a holding 已平仓 are not reversed, by the teller
-- the same day nor by the bank admin, and REVERSAL_NOT_ALLOWED says {"status":"liquidated"}; other refusals say {} as before.
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset
select tests.staff('t1', 'teller') as teller \gset
select app_private.cn_date(now()) as today \gset

-- 沪深 300 at 1 yesterday; s1 buys 100 at 10 times today, then today's net value halves it and the system sells it.
set local session_replication_role = replica;
delete from wealth_days;
delete from wealth_navs;
set local session_replication_role = origin;
insert into wealth_navs (product, day, nav) select p ->> 'key', :'today'::date - 1, 1 from jsonb_array_elements(app_private.setting('wealth_params') -> 'products') p;
select tests.student('s1', 500);
select tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006101', 's1', 'csi300', 100, 10)$$) ->> 'id' as buy \gset
select tests.call(:'teller', $$select buy_wealth('00000000-0000-4000-8000-000000006102', 's1', 'gold', 50)$$) ->> 'id' as other \gset
insert into wealth_navs (product, day, change, rate, nav) values ('csi300', :'today', -50, -50, 0.5);
select app_private.advance_wealth_navs(:'today') >= 0;
select close_txn as close from wealth_holdings where id = '00000000-0000-4000-8000-000000006101' \gset
select is((select status from wealth_holdings where id = '00000000-0000-4000-8000-000000006101'), 'liquidated', '已平仓 the day it was bought');

select is(tests.call(:'teller', format('select reverse_txn(gen_random_uuid(), %L, ''金额录错'')', :'buy')),
  '{"error":"REVERSAL_NOT_ALLOWED","detail":"{\"status\": \"liquidated\"}"}', 'the teller''s own 买入 of today: refused, saying 已平仓');
select is(tests.call(:'teacher', format('select reverse_txn(gen_random_uuid(), %L, ''金额录错'')', :'buy')),
  '{"error":"REVERSAL_NOT_ALLOWED","detail":"{\"status\": \"liquidated\"}"}', 'the bank admin''s too');
select is(tests.call(:'teacher', format('select reverse_txn(gen_random_uuid(), %L, ''业务选错'')', :'close')),
  '{"error":"REVERSAL_NOT_ALLOWED","detail":"{\"status\": \"liquidated\"}"}', 'and its 平仓');
select is(tests.call(:'teller', format('select reverse_txn(gen_random_uuid(), %L, ''业务选错'')', :'close')),
  '{"error":"REVERSAL_NOT_ALLOWED","detail":"{\"status\": \"liquidated\"}"}', 'whoever asks');
select is((select concat_ws(' ', t.status, h.status) from txns t join wealth_holdings h on h.id = t.wealth_id where t.id = :'buy'::uuid),
  'normal liquidated', 'nothing changed');

-- Other refusals as before: an empty detail.
update wealth_holdings set opened_on = opened_on - 1, starts_on = starts_on - 1 where id = '00000000-0000-4000-8000-000000006102';
select tests.call(:'teller', $$select sell_wealth('00000000-0000-4000-8000-000000006102')$$) ->> 'id' as sold \gset
select is(tests.call(:'teller', format('select reverse_txn(gen_random_uuid(), %L, ''业务选错'')', :'sold')),
  '{"error":"REVERSAL_NOT_ALLOWED","detail":"{}"}', 'the teller''s 卖出: refused as before');
select is(tests.call(:'teller', format('select reverse_txn(gen_random_uuid(), %L, ''金额录错'')', :'other')),
  '{"error":"REVERSAL_NOT_ALLOWED","detail":"{}"}', 'a 买入 sold already: as before');
select is(tests.call(:'teacher', format('select reverse_txn(gen_random_uuid(), %L, ''业务选错'')', :'sold')) ->> 'type', 'reversal',
  'the bank admin reverses a 卖出 as before');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

select * from finish();
rollback;
