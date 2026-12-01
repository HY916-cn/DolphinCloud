-- 冲正大额理财的卖出 (PHASE-2.md §10.9, §10.10): 1,000,000 HTB at 10 times, sold at a net value of 3.1 for about
-- 22,000,000 HTB (past integer in 0.01 HTB), is reversed by the bank admin: the value comes back out of 活期 and the
-- holding is open again at the same value; the ledger checks out.
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset
select tests.staff('t1', 'teller') as teller \gset
select tests.student('s1', 1000000) as s1 \gset
set local session_replication_role = replica;
delete from wealth_days;
delete from wealth_navs;
set local session_replication_role = origin;
insert into wealth_navs (product, day, nav) select p ->> 'key', '2025-03-02', 1 from jsonb_array_elements(app_private.setting('wealth_params') -> 'products') p;

select app_private.start_wealth('00000000-0000-4000-8000-000000006701', 's1', 1000000, 'gold', :'teller', now(), 10) is not null;
insert into wealth_navs (product, day, change, rate, nav) values ('gold', '2025-03-03', 0, 0, 3.1);
select (app_private.end_wealth('00000000-0000-4000-8000-000000006701', 'redeemed', :'teller', now())).id as sold \gset
select value_centi as value, interest_centi as interest from wealth_holdings where id = '00000000-0000-4000-8000-000000006701' \gset
select is((select concat_ws(' ', t.amount, a.balance, a.interest_carry) from txns t join accounts a using (student_no) where t.id = :'sold'),
  concat_ws(' ', :value / 100, :value / 100, :value % 100), 'sold for 22,000,000 HTB less a day''s interest, the 零头 kept');
select ok(:value > 2147483647, 'its value past integer');

select tests.call(:'teacher', format($$select reverse_txn(gen_random_uuid(), %L, '业务选错')$$, :'sold')) as rev \gset
select is(concat_ws(' ', :'rev'::jsonb ->> 'type', :'rev'::jsonb ->> 'amount', :'rev'::jsonb ->> 'balance_after'),
  concat_ws(' ', 'reversal', :value / 100, 0), 'the bank admin reverses the sale: the value comes back out of 活期');
select is((select concat_ws(' ', h.status, h.value_centi, h.interest_centi, a.balance, a.interest_carry, a.wealth_total)
    from wealth_holdings h join accounts a using (student_no) where h.id = '00000000-0000-4000-8000-000000006701'),
  concat_ws(' ', 'open', :value, :interest, 0, 0, 1000000), 'and the holding is open again at the same value');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

select * from finish();
rollback;
