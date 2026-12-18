-- 旧台账明细 (PHASE-2.md §14.2, §15; PHASE-1.md §6.5): app_private.import_history keeps the paper ledger's entries in
-- legacy_entries, apart from txns; checks the whole batch first, each student's entries adding up to their opening;
-- skips students who have entries already; writes nothing with p_check; is not open to the API. The entries are read
-- as a student's txns are (RLS, legacy_entries_of) and never change the ledger, the cash, alerts or the checks.
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset
select tests.staff('acc', 'accountant') as accountant \gset
select tests.staff('t1', 'teller') as teller \gset
select tests.staff('keeper', 'storekeeper') as storekeeper \gset
select app_private.cn_date(now()) as today \gset

-- a has an opening of 100, b none, d an opening of 20, c (closed) one of 7; all opened today.
select tests.student('a', 100) as student_a \gset
select tests.student('b', 0) as student_b \gset
select tests.student('d', 20) as student_d \gset
select tests.student('c', 7) as student_c \gset
update students set status = 'closed' where student_no = 'c';

-- The function as postgres (dolphin import-history), its result or {"error", "detail"}.
create function tests.history(p_rows jsonb, p_check boolean default false) returns jsonb language plpgsql as $$
declare v_detail text;
begin
  return app_private.import_history(p_rows, p_check);
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return jsonb_build_object('error', sqlerrm, 'detail', v_detail::jsonb);
end $$;
create function tests.ledger() returns text language sql as $$
  select string_agg(a.student_no || ' ' || a.balance || '/' || a.total_in || ' ' || (select count(*) from txns t where t.student_no = a.student_no),
    ', ' order by a.student_no) from accounts a
$$;
create function tests.entries() returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', source_row, student_no, occurred_on, kind, amount, handler, book_no), ', ' order by source_row), '')
  from legacy_entries
$$;
select tests.ledger() as before \gset
select count(*) as alerts from risk_alerts \gset
select coalesce(jsonb_agg(c order by c.student_no), '[]') as scores from credit_scores c \gset

-- The table: read-only to the API, audited, append-only ------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.legacy_entries'::regclass), 'RLS is on');
select is(array(select privilege_type::text from information_schema.role_table_grants
  where table_schema = 'public' and table_name = 'legacy_entries' and grantee in ('authenticated', 'anon', 'PUBLIC') order by 1),
  '{SELECT}', 'authenticated may only select it, anon nothing');
select is(array(select tgname::text from pg_trigger where tgrelid = 'public.legacy_entries'::regclass and not tgisinternal order by 1),
  '{append_only,append_only_truncate,audit}', 'audited and append-only');

-- Not open to the API ------------------------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'app_private.import_history(jsonb, boolean)', 'execute')
  and not has_function_privilege('anon', 'app_private.import_history(jsonb, boolean)', 'execute')
  and not has_function_privilege('public', 'app_private.import_history(jsonb, boolean)', 'execute'), 'the API cannot call import_history');
select is(tests.err(:'teacher', $$select app_private.import_history('[]')$$),
  'permission denied for function import_history', 'not even the bank admin');

-- The whole batch is checked first ------------------------------------------------------------------------------------
\set first '{"source_row":1,"student_no":"a","kind":"deposit","date":"2020-01-01","amount":100}'
select is(tests.history('{"source_row":1}') -> 'detail', '{"field":"rows"}', 'an array of rows');
select is(tests.history(null, true) -> 'detail', '{"field":"rows"}', 'null rows are refused');
select is(tests.history(jsonb_build_array(:'first'::jsonb, :'first'::jsonb || r)) -> 'detail', d, w)
from (values
  ('{"source_row":null}'::jsonb, '{"row":2,"field":"source_row"}'::jsonb, 'no source_row'),
  ('{"source_row":0}', '{"row":2,"field":"source_row"}', 'a source_row of 0'),
  ('{"source_row":2.5}', '{"row":2,"field":"source_row"}', 'a source_row that is not an integer'),
  ('{"source_row":"2"}', '{"row":2,"field":"source_row"}', 'a source_row as text'),
  ('{"source_row":"x"}', '{"row":2,"field":"source_row"}', 'a source_row that is no number'),
  ('{}', '{"row":2,"field":"source_row"}', 'a source_row twice in the batch'),
  ('{"source_row":2,"student_no":" "}', '{"row":2,"field":"student_no"}', 'a blank student_no'),
  ('{"source_row":2,"student_no":7}', '{"row":2,"field":"student_no"}', 'a student_no that is not text'),
  ('{"source_row":2,"kind":"存"}', '{"row":2,"field":"kind"}', 'a kind the command has not translated'),
  ('{"source_row":2,"kind":"interest"}', '{"row":2,"field":"kind"}', 'a kind that is neither'),
  ('{"source_row":2,"date":null}', '{"row":2,"field":"date"}', 'no date'),
  ('{"source_row":2,"date":"2020-1-1"}', '{"row":2,"field":"date"}', 'a date not written YYYY-MM-DD'),
  ('{"source_row":2,"date":"2020/01/01"}', '{"row":2,"field":"date"}', 'a date with slashes'),
  ('{"source_row":2,"date":"2020-02-30"}', '{"row":2,"field":"date"}', 'a day that does not exist'),
  ('{"source_row":2,"date":20200101}', '{"row":2,"field":"date"}', 'a date as a number'),
  ('{"source_row":2,"amount":0}', '{"row":2,"field":"amount"}', 'an amount of 0'),
  ('{"source_row":2,"amount":-5}', '{"row":2,"field":"amount"}', 'a negative amount'),
  ('{"source_row":2,"amount":1000001}', '{"row":2,"field":"amount"}', 'more than 1,000,000'),
  ('{"source_row":2,"amount":1.5}', '{"row":2,"field":"amount"}', 'an amount that is not an integer'),
  ('{"source_row":2,"amount":"5"}', '{"row":2,"field":"amount"}', 'an amount as text'),
  ('{"source_row":2,"handler":5}', '{"row":2,"field":"handler"}', 'a handler that is not text'),
  (jsonb_build_object('source_row', 2, 'handler', repeat('甲', 51)), '{"row":2,"field":"handler"}', 'a handler of 51 characters'),
  ('{"source_row":2,"book_no":12}', '{"row":2,"field":"book_no"}', 'a book number that is not text')) x(r, d, w);
select is(tests.history(jsonb_build_array(:'first'::jsonb, '"a,deposit"'::jsonb)) -> 'detail', '{"row":2,"field":"source_row"}',
  'a row that is not an object');
select is(tests.history(jsonb_build_array(:'first'::jsonb, :'first'::jsonb || '{"source_row":2,"student_no":"nobody"}')),
  '{"error":"STUDENT_NOT_FOUND","detail":{"row":2}}', 'a student_no that does not exist: STUDENT_NOT_FOUND');
-- The date: not after the student's opening, nor after today for a student with none.
select is(tests.history(jsonb_build_array(:'first'::jsonb || jsonb_build_object('date', :'today'::date + 1))),
  '{"error":"INVALID_INPUT","detail":{"row":1,"field":"date"}}', 'an entry dated after the opening');
select is(tests.history(jsonb_build_array(:'first'::jsonb || '{"student_no":"b","amount":5}',
    :'first'::jsonb || jsonb_build_object('source_row', 2, 'student_no', 'b', 'kind', 'withdraw', 'amount', 5, 'date', :'today'::date + 1))),
  '{"error":"INVALID_INPUT","detail":{"row":2,"field":"date"}}', 'or after today for a student with no opening');
select is(tests.history(jsonb_build_array(:'first'::jsonb || jsonb_build_object('date', :'today'::date)), true) ->> 'rows', '1',
  'an entry on the day of the opening');
select is(tests.entries(), '', 'a rejected batch writes nothing');

-- Each student's entries add up to their opening -----------------------------------------------------------------------
-- a: 10 + 120 − 30 = 100, its opening; b: 5 − 5 = 0 with none; c, closed: 7.
\set rows '[{"source_row":10,"student_no":"a","kind":"deposit","date":"2019-02-01","amount":120,"handler":" 甲 ","book_no":"0012"},{"source_row":11,"student_no":"a","kind":"withdraw","date":"2019-02-01","amount":30,"handler":null},{"source_row":9,"student_no":"a","kind":"deposit","date":"2019-02-01","amount":10,"handler":"","book_no":""},{"source_row":20,"student_no":"b","kind":"deposit","date":"2021-01-01","amount":5},{"source_row":21,"student_no":"b","kind":"withdraw","date":"2021-01-02","amount":5},{"source_row":30,"student_no":"c","kind":"deposit","date":"2018-10-09","amount":7}]'
select is(tests.history(:'rows'::jsonb || '[{"source_row":12,"student_no":"a","kind":"deposit","date":"2019-03-01","amount":1},
    {"source_row":22,"student_no":"b","kind":"withdraw","date":"2021-03-01","amount":3},
    {"source_row":40,"student_no":"d","kind":"deposit","date":"2021-03-01","amount":20}]'),
  '{"error":"LEGACY_TOTAL_MISMATCH","detail":{"students":[{"student_no":"a","total":101,"opening":100},{"student_no":"b","total":-3,"opening":0}]}}',
  'a student whose entries do not add up to the opening refuses the batch, all such students listed');
select is(tests.history('[{"source_row":40,"student_no":"d","kind":"deposit","date":"2021-03-01","amount":19}]', true) -> 'error',
  '"LEGACY_TOTAL_MISMATCH"', 'the check refuses it as the import does');
select is(tests.history('[{"source_row":40,"student_no":"b","kind":"deposit","date":"2021-03-01","amount":19}]') -> 'detail',
  '{"students":[{"student_no":"b","total":19,"opening":0}]}', 'a student with no opening counts as 0');
select is(tests.entries(), '', 'and nothing is written');

-- p_check: counts, writes nothing --------------------------------------------------------------------------------------
select is(tests.history('[]', true), '{"check":true,"rows":0,"skipped":0,"students":0,"skipped_student_nos":[]}', 'an empty batch');
select is(tests.history(:'rows', true), '{"check":true,"rows":6,"skipped":0,"students":3,"skipped_student_nos":[]}',
  'the check: three students, six rows');
select is(tests.entries(), '', 'nothing is written');
select is((select count(*)::int from audit_log where action like 'ledger.history' or action like 'legacy_entries.%'), 0, 'nor logged');

-- The import ---------------------------------------------------------------------------------------------------------
select is(tests.history(:'rows'), '{"check":false,"rows":6,"skipped":0,"students":3,"skipped_student_nos":[]}', 'the import');
select is(tests.entries(), '9 a 2019-02-01 deposit 10, 10 a 2019-02-01 deposit 120 甲 0012, 11 a 2019-02-01 withdraw 30, '
  '20 b 2021-01-01 deposit 5, 21 b 2021-01-02 withdraw 5, 30 c 2018-10-09 deposit 7',
  'written as given: a handler trimmed, an empty one or book number null, the book number as text');
select is((select jsonb_build_object('actor', actor_id, 'target', target, 'after', after) from audit_log where action = 'ledger.history'),
  '{"actor":null,"after":{"rows":6,"skipped":[],"students":3},"target":null}', 'logged as ledger.history, no actor');
select is((select count(*)::int from audit_log a join legacy_entries e on a.target = 'legacy_entries:' || e.id
  where a.action = 'legacy_entries.insert' and a.after ->> 'source_row' = e.source_row::text), 6, 'and each row by the audit trigger');

-- Apart from the ledger ------------------------------------------------------------------------------------------------
select is(tests.ledger(), :'before', 'no txn written, no balance or total_in changed');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();
select is((select count(*) from risk_alerts), :'alerts'::bigint, 'no risk alert');
select is((select coalesce(jsonb_agg(c order by c.student_no), '[]') from credit_scores c), :'scores'::jsonb, 'no credit score changed');
select is(app_private.accrue_interest(:'today'), 3, 'today''s interest: a, b and d, on their balances');
select is((select string_agg(student_no || ' ' || balance, ', ' order by student_no) from interest_accruals where day = :'today'),
  'a 100, b 0, d 20', 'the entries add nothing to them');

-- Append-only ---------------------------------------------------------------------------------------------------------
select throws_ok($$update legacy_entries set amount = 1 where source_row = 9$$, '42501', null, 'an entry cannot be changed');
select throws_ok($$delete from legacy_entries where source_row = 9$$, '42501', null, 'nor deleted');
select throws_ok($$truncate legacy_entries$$, '42501', null, 'nor all of them');

-- Again: a student with entries is skipped whole ------------------------------------------------------------------------
select is(tests.history(:'rows'), '{"check":false,"rows":0,"skipped":3,"students":0,"skipped_student_nos":["a","b","c"]}',
  'run again, every student is skipped');
select is(tests.history('[{"source_row":40,"student_no":"d","kind":"deposit","date":"2021-03-01","amount":20},
    {"source_row":50,"student_no":"b","kind":"deposit","date":"2021-03-01","amount":1}]', true),
  '{"check":true,"rows":1,"skipped":1,"students":1,"skipped_student_nos":["b"]}',
  'b skipped whatever its rows say; d to write');
select is(tests.history('[{"source_row":10,"student_no":"d","kind":"deposit","date":"2021-03-01","amount":20}]'),
  '{"error":"INVALID_INPUT","detail":{"row":1,"field":"source_row"}}', 'a source_row already another student''s');
select is(tests.history('[{"source_row":40,"student_no":"d","kind":"deposit","date":"2021-03-01","amount":20}]') ->> 'rows', '1', 'd');
select is((select after from audit_log where action = 'ledger.history' order by id desc limit 1),
  '{"rows":1,"skipped":[],"students":1}', 'logged again');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

-- Who reads them: as txns ---------------------------------------------------------------------------------------------
select is(tests.call(:'student_a', 'select jsonb_agg(source_row order by source_row) from legacy_entries'), '[9,10,11]',
  'a student reads their own entries');
select is(tests.call(:'student_b', 'select jsonb_agg(source_row order by source_row) from legacy_entries'), '[20,21]', 'and no one else''s');
select is(tests.call(:'accountant', 'select count(*) from legacy_entries'), '7', 'the accountant reads them all');
select is(tests.call(:'teacher', 'select count(*) from legacy_entries'), '7', 'so does the bank admin');
select is(tests.call(:'teller', 'select count(*) from legacy_entries'), '0', 'the teller none directly');
select is(tests.call(:'storekeeper', 'select count(*) from legacy_entries'), '0', 'nor the storekeeper');
select is(tests.err(:'teacher', 'insert into legacy_entries (student_no, occurred_on, kind, amount, source_row)
  values (''a'', ''2020-01-01'', ''deposit'', 1, 99)'), 'permission denied for table legacy_entries', 'no one writes them');

-- legacy_entries_of: by date, then ledger row
\set a_entries '[{"kind":"deposit","amount":10,"book_no":null,"handler":null,"source_row":9,"occurred_on":"2019-02-01"},{"kind":"deposit","amount":120,"book_no":"0012","handler":"甲","source_row":10,"occurred_on":"2019-02-01"},{"kind":"withdraw","amount":30,"book_no":null,"handler":null,"source_row":11,"occurred_on":"2019-02-01"}]'
select is(tests.call(:'student_a', 'select legacy_entries_of()'), :'a_entries'::jsonb, 'the student their own, by date and row');
select is(tests.call(:'student_a', 'select legacy_entries_of(''a'')'), :'a_entries'::jsonb, 'named as theirs');
select is(tests.err(:'student_a', 'select legacy_entries_of(''b'')'), 'FORBIDDEN', 'not another student''s');
select is(tests.call(:'teller', 'select legacy_entries_of(''a'')'), :'a_entries'::jsonb, 'the teller anyone''s');
select is(tests.call(:'accountant', 'select legacy_entries_of(''b'')') -> 0 ->> 'source_row', '20', 'the accountant too');
select is(tests.call(:'teacher', 'select legacy_entries_of(''d'')'),
  '[{"kind":"deposit","amount":20,"book_no":null,"handler":null,"source_row":40,"occurred_on":"2021-03-01"}]', 'and the bank admin');
select is(tests.call(:'teacher', 'select legacy_entries_of(''nobody'')') ->> 'error', 'STUDENT_NOT_FOUND', 'a student who does not exist');
select is(tests.err(:'teacher', 'select legacy_entries_of()'), 'FORBIDDEN', 'staff name the student');
select is(tests.err(:'storekeeper', 'select legacy_entries_of(''a'')'), 'FORBIDDEN', 'the storekeeper reads none');
select is(tests.call(:'teacher', format('select legacy_entries_of(%L)', 'a')) = :'a_entries'::jsonb
  and tests.call(:'student_d', 'select legacy_entries_of()') -> 0 ->> 'amount' = '20', true, 'each sees the same entries');

-- A reversed opening stands for 0 -------------------------------------------------------------------------------------
select tests.student('r', 40);
update txns set status = 'reversed' where student_no = 'r' and type = 'opening';
select is(tests.history('[{"source_row":60,"student_no":"r","kind":"deposit","date":"2021-03-01","amount":40}]') -> 'detail',
  '{"students":[{"student_no":"r","total":40,"opening":0}]}', 'its entries add up to 0');
select is(tests.history('[{"source_row":60,"student_no":"r","kind":"deposit","date":"2021-03-01","amount":40},
  {"source_row":61,"student_no":"r","kind":"withdraw","date":"2021-03-02","amount":40}]', true) ->> 'rows', '2', 'so these may go in');

select * from finish();
rollback;
