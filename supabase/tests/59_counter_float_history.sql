-- 贷款期限、配钞、补拿备用金与以前的下班总结 (PHASE-2.md §4, §7.1, §10.3, §10.4, §16.1, §16.2): a new loan runs 2, 4,
-- 12, 24 or 48 weeks with equal principal spread evenly; cash goes out of what the cash box holds; a teller on duty adds
-- 备用金 fetched later; any duty's summary can be read again from 考勤.
\ir helpers/setup.psql

select tests.staff('t1', 'teller') as t1 \gset
select tests.staff('t2', 'teller') as t2 \gset
select tests.staff('t3', 'teller') as t3 \gset
select tests.staff('acc', 'accountant') as acc \gset
select tests.staff('p1', 'president') as p1 \gset
select tests.staff('admin', 'teacher') as admin \gset
select tests.student('s1', 200) as s1 \gset
select tests.student('s2', 200) as s2 \gset
select tests.student('s3', 0) as s3 \gset
select tests.student('s4', 0) as s4 \gset
select tests.student('s5', 0) as s5 \gset
create function tests.at(p text) returns timestamptz language sql as $$ select (p::timestamp) at time zone 'Asia/Shanghai' $$;
-- The duties the helper opened ended two hours ago; t1 and t2 come on duty with 备用金.
update duty set started_at = now() - interval '3 hours', ended_at = now() - interval '2 hours', txns = 0;
select tests.call(:'t1', $$select start_duty('{"1":20,"2":10,"5":4}')$$) ->> 'id' as d1 \gset
select tests.call(:'t2', $$select start_duty('{"5":1,"2":3}')$$) ->> 'id' as d2 \gset

-- 期限: 2, 4, 12, 24 or 48 weeks.
select is(tests.call(:'t1', $$select loan_preview('s1', 100, 'installment', 3)$$),
  '{"error":"INVALID_INPUT","detail":"{\"field\": \"periods\", \"options\": [2, 4, 12, 24, 48]}"}', 'the preview names the lengths a loan may have');
select is(tests.err(:'t1', format($$select open_loan(gen_random_uuid(), 's1', 10, 'x', %L, %s, 'account')$$, p, k)), 'INVALID_INPUT',
  format('%s %s is refused', p, k))
from (values ('bullet', 1), ('bullet', 8), ('installment', 6), ('installment', 50)) t(p, k);
select is(tests.call(:'t1', $$select loan_quote('s1')$$) - array['student_no', 'score', 'limit', 'rate', 'penalty_rate', 'balance', 'term', 'blocked', 'loan'],
  '{"periods":[2,4,12,24,48],"max_weeks":48,"max_periods":48}', 'the quote lists the lengths');

-- 48 periods: 130 in 14 periods of 2 and 34 of 3, the whole plan with its interest and totals.
select tests.call(:'t1', $$select loan_preview('s1', 130, 'installment', 48)$$) as p48 \gset
select is(jsonb_path_query_array(:'p48'::jsonb, '$.schedule[*].principal'),
  to_jsonb(array_fill(2, array[14]) || array_fill(3, array[34])), 'equal principal: the remainder 1 HTB each on the last periods');
select is(array[jsonb_array_length(:'p48'::jsonb -> 'schedule'), (:'p48'::jsonb ->> 'principal')::integer,
    (select sum((e ->> 'principal')::integer)::integer from jsonb_array_elements(:'p48'::jsonb -> 'schedule') e)],
  array[48, 130, 130], '48 periods adding up to the principal');
select is(:'p48'::jsonb ->> 'last_due_on', (app_private.cn_date(now()) + 336)::text, 'the last due 48 weeks on');
select is(array[(:'p48'::jsonb ->> 'total')::integer,
    (select sum((e ->> 'amount')::integer)::integer from jsonb_array_elements(:'p48'::jsonb -> 'schedule') e)],
  array[130 + (:'p48'::jsonb ->> 'interest')::integer, 130 + (:'p48'::jsonb ->> 'interest')::integer],
  'each period''s amount is its principal and interest; total the principal and all the interest');
select is((select bool_and((e ->> 'amount')::integer = (e ->> 'principal')::integer + (e ->> 'interest')::integer
    and (e ->> 'due_on')::date = app_private.cn_date(now()) + 7 * (e ->> 'seq')::integer) from jsonb_array_elements(:'p48'::jsonb -> 'schedule') e),
  true, 'due each 7 days');
select is((select (e ->> 'interest_centi')::integer from jsonb_array_elements(:'p48'::jsonb -> 'schedule') e where e ->> 'seq' = '48'),
  7 * floor(3 * (:'p48'::jsonb ->> 'rate')::numeric / 7)::integer, 'the last period accrues on the 3 HTB left');

-- All at once in 48 weeks: 336 days of interest on the whole principal, rounded up.
select tests.call(:'t1', $$select loan_preview('s1', 130, 'bullet', 48)$$) as b48 \gset
select is(array[jsonb_array_length(:'b48'::jsonb -> 'schedule'), (:'b48'::jsonb #>> '{schedule,0,interest_centi}')::integer,
    (:'b48'::jsonb ->> 'interest')::integer],
  array[1, 336 * floor(130 * (:'b48'::jsonb ->> 'rate')::numeric / 7)::integer,
    ceil(336 * floor(130 * (:'b48'::jsonb ->> 'rate')::numeric / 7) / 100.0)::integer], 'one period, 48 weeks of interest');

-- 放款 in 48 periods: the plan as previewed.
select tests.call(:'t1', $$select open_loan('00000000-0000-4000-8000-000000005901', 's1', 130, '买书', 'installment', 48, 'account')$$) as l48 \gset
select is(array[:'l48'::jsonb #>> '{loan,periods}', jsonb_array_length(:'l48'::jsonb #> '{loan,schedule}')::text,
    :'l48'::jsonb #>> '{loan,schedule,47,due_on}', :'l48'::jsonb #>> '{loan,next,amount}'],
  array['48', '48', (app_private.cn_date(now()) + 336)::text, '2'], 'paid out: 48 periods, 2 HTB this period');
select is(jsonb_path_query_array(:'l48'::jsonb, '$.loan.schedule[*].principal'), jsonb_path_query_array(:'p48'::jsonb, '$.schedule[*].principal'),
  'the plan is the preview''s');

-- Paying more: 100 in 12 periods is 8 × 8 and 4 × 9; 30 today pays period 1 and spreads 70 over 11 periods as 7 × 6, 4 × 7.
select tests.call(:'t1', $$select open_loan('00000000-0000-4000-8000-000000005902', 's2', 100, '买书', 'installment', 12, 'account')$$) as l12 \gset
select is(jsonb_path_query_array(:'l12'::jsonb, '$.loan.schedule[*].principal'), to_jsonb(array_fill(8, array[8]) || array_fill(9, array[4])),
  '12 periods of equal principal');
select tests.call(:'t1', $$select repay_loan('00000000-0000-4000-8000-000000005903', '00000000-0000-4000-8000-000000005902', 30, 'account', null)$$) as r12 \gset
select is(jsonb_path_query_array(:'r12'::jsonb, '$.loan.schedule[*].principal'),
  to_jsonb(array[8] || array_fill(6, array[7]) || array_fill(7, array[4])), 'what is left spread again evenly');
select is(:'r12'::jsonb #>> '{loan,remaining}', '70', '70 left');

-- 逾期 in a long plan: s3 borrowed 48 in cash in 48 periods on 3 March 2025 and has nothing in 活期.
select app_private.start_loan('00000000-0000-4000-8000-000000005904', 's3', 48, '测试', 'installment', 48, 'cash', :'admin', tests.at('2025-03-03 09:00'))
  is not null;
select app_private.collect_loans('2025-03-10');
select is((select concat_ws(' ', l.status, (select count(*) from loan_periods p where p.loan_id = l.id and p.overdue_at is not null))
  from loans l where l.id = '00000000-0000-4000-8000-000000005904'), 'overdue 1', 'the first period 逾期, the 47 after it not yet');
select is((select string_agg(rule, ',') from credit_events where student_no = 's3'), 'overdue', '−50 once');
select app_private.accrue_loans('2025-03-11');
select is((select interest_centi from loans where id = '00000000-0000-4000-8000-000000005904'),
  (select floor((47 * rate + 1 * app_private.penalty_rate(rate)) / 7)::integer from loans where id = '00000000-0000-4000-8000-000000005904'),
  'the overdue period at the penalty rate, the rest at the loan''s');
-- A loan of before keeps its 8 periods.
select app_private.start_loan('00000000-0000-4000-8000-000000005905', 's4', 16, '测试', 'installment', 8, 'cash', :'admin', tests.at('2025-03-03 10:00'))
  is not null;
update loans set status = 'overdue' where id = '00000000-0000-4000-8000-000000005905';
select is((select concat_ws(' ', periods, status) from loans where id = '00000000-0000-4000-8000-000000005905'), '8 overdue', 'loans of before keep 1–8');

-- 配钞: the fewest notes out of what the box holds, the larger first among as few; the same cases as
-- client/src/lib/cash.test.mjs (planPayout).
select is(app_private.box_change(b::jsonb, a, f) - 'in_box', jsonb_build_object('counts', c::jsonb, 'paid', p, 'short', s, 'fetch', x::jsonb),
  format('配钞 %s from %s', a, b))
from (values
  (0,  '{"1":5,"2":5,"5":5,"10":5}',   '{1,2,5,10}'::integer[], '{}',                           0,  0,  '{}'),
  (28, '{"1":5,"2":5,"5":5,"10":5}',   '{1,2,5,10}', '{"10":2,"5":1,"2":1,"1":1}', 28, 0,  '{}'),
  (25, '{"1":12,"2":6,"5":1,"10":3}',  '{1,2,5,10}', '{"10":2,"5":1}',             25, 0,  '{}'),
  (20, '{"1":0,"2":10,"5":0,"10":1}',  '{1,2,5,10}', '{"10":1,"2":5}',             20, 0,  '{}'),
  (6,  '{"1":0,"2":3,"5":1,"10":0}',   '{1,2,5,10}', '{"2":3}',                    6,  0,  '{}'),
  (13, '{"1":0,"2":4,"5":1,"10":1}',   '{1,2,5,10}', '{"5":1,"2":4}',              13, 0,  '{}'),
  (8,  '{"1":4,"2":3,"5":2,"10":0}',   '{1,2,5,10}', '{"5":1,"2":1,"1":1}',        8,  0,  '{}'),
  (37, '{"1":1,"2":0,"5":0,"10":4}',   '{1,2,5,10}', '{"10":3,"1":1}',             31, 6,  '{"5":1,"1":1}'),
  (37, '{"1":5,"2":0,"5":0,"10":2}',   '{1,2,5,10}', '{"10":2,"1":5}',             25, 12, '{"10":1,"2":1}'),
  (3,  '{"1":0,"2":2,"5":0,"10":0}',   '{1,2,5,10}', '{"2":1}',                    2,  1,  '{"1":1}'),
  (15, '{"1":0,"2":0,"5":0,"10":0}',   '{1,2,5,10}', '{}',                         0,  15, '{"10":1,"5":1}'),
  (12, '{"1":2,"2":-1,"5":1,"10":-3}', '{1,2,5,10}', '{"5":1,"1":2}',              7,  5,  '{"5":1}'),
  (4,  '{"1":5,"2":5,"3":5}',          '{1,2,3}',    '{"3":1,"1":1}',              4,  0,  '{}'),
  (9,  '{"1":1,"2":1,"5":1,"10":1}',   '{1,2,5,10}', '{"5":1,"2":1,"1":1}',        8,  1,  '{"1":1}')) t(a, b, f, c, p, s, x);
-- Against every way to pay out of small boxes (as cash.test.mjs): the fewest notes when the amount can be made, else
-- the most that can be made below it; never more of a note than the box holds.
create table tests.boxes as
  select i, jsonb_build_object('1', i % 4, '2', (i >> 2) % 5, '5', (i >> 4) % 3, '10', (i >> 6) % 3) as box from generate_series(0, 299) i;
create table tests.best as   -- every sum each box can make, with the fewest notes
  select i, a * 10 + b * 5 + c * 2 + d as s, min(a + b + c + d) as n
  from tests.boxes, generate_series(0, (box ->> '10')::integer) a, generate_series(0, (box ->> '5')::integer) b,
    generate_series(0, (box ->> '2')::integer) c, generate_series(0, (box ->> '1')::integer) d
  group by 1, 2;
create table tests.plans as
  select i, amount, box, app_private.box_change(box, amount, '{1,2,5,10}') as plan from tests.boxes, generate_series(0, 45) amount;
select is(count(*), 0::bigint, 'the fewest notes for every amount up to 45 out of 300 small boxes')
from tests.plans x left join tests.best e on e.i = x.i and e.s = x.amount
where case when e.s is not null
    then (x.plan ->> 'short')::integer <> 0 or (select coalesce(sum(value::integer), 0) from jsonb_each_text(x.plan -> 'counts')) <> e.n
    else (x.plan ->> 'short')::integer = 0
      or not exists (select 1 from tests.best b where b.i = x.i and b.s = (x.plan ->> 'paid')::integer)
      or exists (select 1 from tests.best b where b.i = x.i and b.s > (x.plan ->> 'paid')::integer and b.s < x.amount)
  end
  or (select coalesce(sum(key::integer * value::integer), 0) from jsonb_each_text(x.plan -> 'counts')) <> (x.plan ->> 'paid')::integer
  or exists (select 1 from jsonb_each_text(x.plan -> 'counts') c where c.value::integer > (x.box ->> c.key)::integer);

-- At the counter: t1's box is the 备用金 {"1":20,"2":10,"5":4} (and the loans paid into accounts).
select is(tests.call(:'t1', $$select cash_plan(13)$$),
  '{"amount":13,"box":{"1":20,"2":10,"5":4,"10":0},"in_box":60,"counts":{"5":2,"2":1,"1":1},"paid":13,"short":0,"fetch":{}}',
  'no 10 in the box: 5 × 2, 2, 1');
select is(tests.call(:'t1', $$select cash_plan(70)$$) - 'box' - 'counts',
  '{"amount":70,"in_box":60,"paid":60,"short":10,"fetch":{"10":1}}', 'the box holds 60: 10 short, fetch a 10');
select is(tests.call(:'t1', $$select cash_plan(3, '{"10":1}')$$) -> 'counts', '{"2":1,"1":1}', 'the notes received for 兑换 go in first');
select is(tests.call(:'t2', $$select cash_plan(6)$$) -> 'counts', '{"2":3}', '6 out of a 5 and three 2s: 2 × 3');
select is(tests.call(:'t2', $$select withdraw(gen_random_uuid(), 's2', 6)$$) -> 'denominations', '{"2": 3}', 'the withdrawal pays the plan');
select is(tests.call(:'t2', $$select withdraw(gen_random_uuid(), 's2', 3)$$),
  '{"error":"CHANGE_UNAVAILABLE","detail":"{\"paid\": 0, \"fetch\": {\"1\": 1, \"2\": 1}, \"short\": 3, \"amount\": 3, \"in_box\": 5}"}',
  'a 5 cannot pay 3: refused with what to fetch');
select is((select count(*)::integer from txns where student_no = 's2' and type = 'withdraw'), 1, 'and nothing paid out');
-- t2's box now holds one 5: change only the notes just received can make.
select is(tests.call(:'t2', $$select cash_plan(4, '{"2":2}')$$) - 'box',
  '{"amount":4,"in_box":9,"counts":{"2":2},"paid":4,"short":0,"fetch":{}}', 'the change from the notes just received alone');
select is(tests.call(:'t2', $$select cash_plan(4, '{"10":1}')$$) - 'box' - 'counts',
  '{"amount":4,"in_box":15,"paid":0,"short":4,"fetch":{"2":2}}', 'a 10 received and a 5 cannot make 4: what to fetch');
select is(tests.call(:'t1', $$select withdraw('00000000-0000-4000-8000-000000005906', 's1', 13)$$) -> 'denominations', '{"1": 1, "2": 1, "5": 2}',
  't1''s withdrawal of 13');
select is(tests.err(:'t1', $$select open_loan(gen_random_uuid(), 's5', 100, '买书', 'bullet', 2, 'cash')$$), 'CHANGE_UNAVAILABLE',
  'a loan in cash out of the box too');
select is(tests.err(:'t3', $$select cash_plan(5)$$), 'OFF_DUTY', 'on duty');
select is(tests.err(:'t1', $$select cash_plan(0)$$), 'INVALID_AMOUNT', '1 HTB or more');
select is(tests.err(:'t1', $$select cash_plan(5, '{"3":1}')$$), 'INVALID_AMOUNT', 'notes received of the configured denominations');

-- 补拿备用金: added to this duty's 备用金, each fetch on its own row.
select tests.call(:'t1', $$select add_float('00000000-0000-4000-8000-0000000059a1', '{"10":3,"5":0}')$$) as f1 \gset
select is((:'f1'::jsonb -> 'float_add') - 'id' - 'created_at', jsonb_build_object('notes', '{"10":3}'::jsonb, 'total', 30,
  'operator_id', :'t1', 'operator_name', 't1'), 'the fetch: its notes, total and who');
select is(array[:'f1'::jsonb #>> '{float,total}', :'f1'::jsonb #>> '{float,counts,10}', :'f1'::jsonb #>> '{expected,counts,10}',
    jsonb_array_length(:'f1'::jsonb -> 'float_adds')::text], array['90', '3', '3', '1'], '备用金 and 应有 count it');
select is(tests.call(:'t1', $$select add_float('00000000-0000-4000-8000-0000000059a1', '{"10":3}')$$) #>> '{float,total}', '90', 'sent again, the same');
select is((select count(*)::integer from float_adds), 1, 'one row');
select is(tests.call(:'t1', $$select cash_plan(70)$$) - 'box' - 'amount' - 'in_box',
  '{"counts":{"10":3,"5":2,"2":9,"1":12},"paid":70,"short":0,"fetch":{}}', 'the box can now pay 70');
select is(tests.err(:'t1', format($$select add_float(gen_random_uuid(), %L)$$, f)), e, w)
from (values ('{"10":0}', 'INVALID_AMOUNT', 'at least one note'), ('{}', 'INVALID_AMOUNT', 'not none'),
  ('{"3":1}', 'INVALID_AMOUNT', 'of the configured denominations'), ('{"1":-1}', 'INVALID_AMOUNT', 'not negative'),
  ('[1]', 'INVALID_AMOUNT', 'an object')) t(f, e, w);
select is(tests.err(:'t1', $$select add_float(null, '{"1":1}')$$), 'INVALID_INPUT', 'an id');
select is(tests.err(:'t2', $$select add_float('00000000-0000-4000-8000-0000000059a1', '{"10":3}')$$), 'INVALID_INPUT', 'not another teller''s id');
select is(tests.err(:'t3', $$select add_float(gen_random_uuid(), '{"1":1}')$$), 'OFF_DUTY', 'on duty');
select is(tests.err(w, $$select add_float(gen_random_uuid(), '{"1":1}')$$), 'FORBIDDEN', 'the teller''s alone')
from unnest(array[:'acc', :'p1', :'admin']::uuid[]) w;
select is((select count(*)::integer from audit_log where action = 'float_adds.insert' and actor_id = :'t1'), 1, 'logged');
select tests.call(:'t1', $$select add_float('00000000-0000-4000-8000-0000000059a2', '{"1":5}')$$) is not null;

-- 下班 balanced with the fetched notes.
select tests.call(:'t1', $$select duty_cash()$$) as c1 \gset
select tests.call(:'t1', format($$select end_duty(%s, %L)$$, jsonb_array_length(tests.call(:'t1', $$select duty_txns()$$)),
  :'c1'::jsonb #> '{expected,counts}')) as e1 \gset
select is(array[:'e1'::jsonb ->> 'balanced', :'e1'::jsonb #>> '{float,10}', :'e1'::jsonb #>> '{float,1}'], array['true', '3', '25'],
  '轧账 counts the 备用金 fetched');

-- 以前的下班总结: the teller their own, the accountant, president and bank admin anyone's.
select tests.call(:'t1', format($$select duty_txns(%L)$$, :'d1')) as h1 \gset
select is(jsonb_array_length(:'h1'::jsonb), (:'e1'::jsonb ->> 'txns')::integer, 'the duty''s transactions, as many as 下班 counted');
select is(jsonb_path_query_array(:'h1'::jsonb, '$[*].type'), '["loan", "loan", "repay", "withdraw"]', 'all of them');
select is(tests.call(w, format($$select duty_txns(%L)$$, :'d1')), :'h1'::jsonb, 'read alike by the accountant, president and bank admin')
from unnest(array[:'acc', :'p1', :'admin']::uuid[]) w;
select is(tests.err(:'t2', format($$select duty_txns(%L)$$, :'d1')), 'FORBIDDEN', 'not another teller''s');
select is(tests.err(:'t1', $$select duty_txns()$$), 'OFF_DUTY', 'without a duty, the open one when off duty');
select is(tests.err(:'t1', $$select duty_txns(gen_random_uuid())$$), 'INVALID_INPUT', 'a duty that exists');
select is(jsonb_path_query_array(tests.call(:'t1', format($$select duty_cash(%L)$$, :'d1')), '$.float_adds[*].total'), '[30, 5]',
  'the cash table lists each fetch');

-- The list for 考勤.
select tests.call(:'t1', $$select duty_history()$$) as l1 \gset
select is(jsonb_array_length(:'l1'::jsonb), 2, 'the teller''s own duties');
select is(:'l1'::jsonb -> 0, jsonb_build_object('id', :'d1', 'user_id', :'t1', 'name', 't1', 'started_at', (select started_at from duty where id = :'d1'),
  'ended_at', (select ended_at from duty where id = :'d1'), 'txns', 4, 'status', 'pending', 'float_adds', 2,
  'shifts', jsonb_build_array(jsonb_build_object('day', app_private.cn_date(now()), 'shift', app_private.shift_of(now())))),
  'newest first: times, transactions, 轧账 status, fetches and the shifts of 上班 and 下班');
select is(tests.call(:'t2', $$select duty_history()$$) #>> '{0,status}', 'open', 'an open duty is listed');
select is(tests.call(:'t2', $$select duty_history()$$) #>> '{0,txns}', '1', 'with its transactions so far');
select is(tests.err(:'t1', format($$select duty_history(%L)$$, :'t2')), 'FORBIDDEN', 'not another teller''s');
select is(jsonb_array_length(tests.call(w, $$select duty_history()$$)), (select count(*)::integer from duty), 'everyone''s for the back office')
from unnest(array[:'acc', :'p1', :'admin']::uuid[]) w;
select is(jsonb_path_query_array(tests.call(:'acc', format($$select duty_history(%L)$$, :'t1')), '$[*].id'),
  jsonb_build_array(:'d1', (select id from duty where user_id = :'t1' and id <> :'d1')), 'or one teller''s');
select is(jsonb_path_query_array(tests.call(:'acc', format($$select duty_history(%L, p_before => %L, p_limit => 1)$$, :'t1', :'d1')), '$[*].id'),
  jsonb_build_array((select id from duty where user_id = :'t1' and id <> :'d1')), 'a page after a duty');
select is(tests.call(:'acc', format($$select duty_history(p_from => %L)$$, app_private.cn_date(now()) + 1)), '[]', 'by the day 上班 began');
select is(tests.err(:'acc', $$select duty_history(p_limit => 51)$$), 'INVALID_INPUT', '50 at most a page');
select is(tests.err(:'acc', $$select duty_history(p_before => gen_random_uuid())$$), 'INVALID_INPUT', 'after a duty that exists');

-- A duty begun before today takes no 备用金.
update duty set started_at = now() - interval '1 day' where id = :'d2';
select is(tests.err(:'t2', $$select add_float(gen_random_uuid(), '{"1":1}')$$), 'STALE_DUTY', 'end the stale duty first');

select * from finish();
rollback;
