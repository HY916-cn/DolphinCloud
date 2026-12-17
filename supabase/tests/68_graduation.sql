-- 毕业 (PHASE-1.md §5.2, §6.4, §6.5): the daily job graduates students past their division's last grade; a student past
-- the grades stays graduated; a roster brings in graduated students; a graduated or closed student shows the cohort only.
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset
select tests.staff('t1', 'teller') as teller \gset
select tests.staff('acc', 'accountant') as acc \gset

-- 自动毕业 ---------------------------------------------------------------------------------------------------------
-- The school year 2024–25 ends on 31 August 2025 (promotion_date 09-01). p6 is in 六年级 and j9 in 九年级 then; p5 and j8
-- move up to 六年级 and 九年级; pf is a frozen 六年级, pc a closed one; old and jold left years ago but are still normal.
select is(app_private.setting('promotion_date') #>> '{}', '09-01', 'promotion_date is 09-01');
select tests.student('p6', 0, null, 'primary', 2019);
select tests.student('p5', 0, null, 'primary', 2020);
select tests.student('j9', 0, null, 'junior', 2022);
select tests.student('j8', 0, null, 'junior', 2023);
select tests.student('pf', 0, null, 'primary', 2019);   update students set status = 'frozen' where student_no = 'pf';
select tests.student('pc', 0, null, 'primary', 2019);   update students set status = 'closed' where student_no = 'pc';
select tests.student('old', 0, null, 'primary', 2015);
select tests.student('jold', 0, null, 'junior', 2018);  update students set status = 'frozen' where student_no = 'jold';

select is(array[app_private.past_division('primary', 2019, '2025-08-31'), app_private.past_division('primary', 2019, '2025-09-01'),
    app_private.past_division('junior', 2022, '2025-08-31'), app_private.past_division('junior', 2022, '2025-09-01'),
    app_private.past_division('primary', 2020, '2025-09-01'), app_private.past_division('junior', 2023, '2025-09-01')],
  array[false, true, false, true, false, false], 'past the division: 六年级 and 九年级 from promotion_date, 五年级 and 八年级 not');
select ok(not has_function_privilege('authenticated', 'app_private.graduate_students(date)', 'execute')
  and not has_function_privilege('anon', 'app_private.graduate_students(date)', 'execute'), 'the API cannot call graduate_students');

create function tests.statuses() returns text language sql as $$
  select string_agg(student_no || ' ' || status, ', ' order by student_no) from students
  where student_no in ('p6', 'p5', 'j9', 'j8', 'pf', 'pc', 'old', 'jold')
$$;
create function tests.graduations() returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', after ->> 'day', after ->> 'count', after -> 'student_nos'), '; ' order by after ->> 'day'), '')
  from audit_log where action = 'student.graduate'
$$;

delete from terms;
update job_runs set done_to = '2025-08-28', last_ok = null, last_err = null;
savepoint on_time;

-- On time: the jobs run each morning.
select is(app_private.run_jobs('2025-08-30') -> 'failed', 'null', 'the job of 29 August runs');
select is(tests.statuses(), 'j8 normal, j9 normal, jold graduated, old graduated, p5 normal, p6 normal, pc closed, pf frozen',
  'its first run graduates the students already past their grades, frozen ones too');
select is(tests.graduations(), '2025-08-29 2 ["jold", "old"]', 'one system audit entry names them');
select ok((select bool_and(actor_id is null) from audit_log where action = 'student.graduate'), 'with no actor');
select is(app_private.run_jobs('2025-08-31') -> 'failed', 'null', 'the job of 30 August runs');
select is(tests.statuses(), 'j8 normal, j9 normal, jold graduated, old graduated, p5 normal, p6 normal, pc closed, pf frozen',
  'the day before the last day of the year: nobody graduates');
select is((select count(*)::int from audit_log where action = 'student.graduate'), 1, 'and no audit entry is written');
select is(app_private.run_jobs('2025-09-01') -> 'failed', 'null', 'the job of 31 August runs');
select is(tests.statuses(), 'j8 normal, j9 graduated, jold graduated, old graduated, p5 normal, p6 graduated, pc closed, pf graduated',
  'the last day of the year: 六年级 and 九年级 graduate, frozen too; 五年级, 八年级 and the closed account do not');
select is(tests.graduations(), '2025-08-29 2 ["jold", "old"]; 2025-08-31 3 ["j9", "p6", "pf"]', 'the audit entry of that day');
select is((select array_agg(target order by target) from audit_log where action = 'students.update' and after ->> 'status' = 'graduated'),
  array['students:j9', 'students:jold', 'students:old', 'students:p6', 'students:pf'], 'the students audit trigger logs each row');
select is(app_private.run_jobs('2025-09-03') -> 'failed', 'null', 'the jobs of 1 and 2 September run');
select tests.statuses() as on_time_statuses, tests.graduations() as on_time_graduations \gset

-- Late: the same days caught up at once.
rollback to savepoint on_time;
select is(tests.statuses(), 'j8 normal, j9 normal, jold frozen, old normal, p5 normal, p6 normal, pc closed, pf frozen', 'back before the jobs');
select is(app_private.run_jobs('2025-09-03') -> 'failed', 'null', 'catching up 29 August to 2 September at once');
select is(tests.statuses(), :'on_time_statuses', 'the students end as when the jobs ran on time');
select is(tests.graduations(), :'on_time_graduations', 'with the same audit entries, each on its day');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

-- 手动改状态 --------------------------------------------------------------------------------------------------------
-- Today p5 (2020) and j8 (2023) are past their grades whatever the jobs did; s4 is in 四年级.
select tests.student('s4');
select is(tests.call(:'teacher', $$select set_student_status('p5', 'frozen')$$) ->> 'detail', '{"field": "status"}',
  'a student past the grades cannot be frozen');
select is(tests.call(:'teacher', $$select set_student_status('j8', 'normal')$$) ->> 'error', 'INVALID_INPUT', 'nor made normal');
select is(tests.call(:'teacher', $$select set_student_status('p6', 'normal')$$) ->> 'error', 'INVALID_INPUT',
  'a graduated student past the grades cannot be made normal again');
select is((select string_agg(status, ' ' order by student_no) from students where student_no in ('j8', 'p5', 'p6')), 'normal normal graduated',
  'so their status is as it was');
select is(tests.call(:'teacher', $$select set_student_status('p5', 'graduated')$$) ->> 'status', 'graduated', 'they can be graduated');
select is(tests.err(:'teacher', $$select set_student_status('pc', 'normal')$$), 'ACCOUNT_CLOSED', 'a closed account is still refused as closed');
select is(tests.call(:'teacher', $$select set_student_status('s4', 'graduated')$$) ->> 'status', 'graduated', 'a student in the grades graduates by hand');
select is(tests.call(:'teacher', $$select set_student_status('s4', 'normal')$$) ->> 'status', 'normal', 'and can be made normal again');

-- 导入已毕业学生 ----------------------------------------------------------------------------------------------------
-- Rows write P4 / P7 / J7 / J10 for the cohorts now in 四年级 / past 六年级 / in 七年级 / past 九年级, P-1 / J3 for ones more than a year from starting.
create function tests.roster(p_rows text) returns jsonb language sql as $$
  select tests.call((select id from profiles where login_id = 'teacher'), format('select import_roster(%L)',
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(p_rows,
      '"P4"', (app_private.grade_of('primary', 0) - 4)::text, 'g'), '"P7"', (app_private.grade_of('primary', 0) - 7)::text, 'g'),
      '"P-1"', (app_private.grade_of('primary', 0) + 1)::text, 'g'), '"J7"', (app_private.grade_of('junior', 0) - 7)::text, 'g'),
      '"J10"', (app_private.grade_of('junior', 0) - 10)::text, 'g'), '"J3"', (app_private.grade_of('junior', 0) - 3)::text, 'g')))
$$;
select app_private.grade_of('primary', 0) - 4 as p4, app_private.grade_of('primary', 0) - 7 as p7,
  app_private.grade_of('junior', 0) - 7 as j7, app_private.grade_of('junior', 0) - 10 as j10 \gset

select tests.roster($$[
  {"student_no":"g1","name":"毕一","division":"primary","cohort":"P7","class_no":2,"opening_balance":50},
  {"student_no":"g2","name":"毕二","division":"junior","cohort":"J10","class_no":1},
  {"student_no":"n1","name":"新一","division":"primary","cohort":"P4","class_no":4}]$$) as imported \gset
select is(:'imported'::jsonb - 'accounts', '{"created":3,"updated":0,"graduated":2}', 'three new accounts, two of them graduated');
select is((:'imported'::jsonb -> 'accounts' -> 0) - 'password', jsonb_build_object('student_no', 'g1', 'name', '毕一', 'division', 'primary',
  'cohort', :p7, 'class_no', 2, 'class_label', null, 'status', 'graduated'), 'a graduated student: the cohort, no class');
select is((:'imported'::jsonb -> 'accounts' -> 2) ->> 'status', 'normal', 'one in the grades is normal');
select ok((:'imported'::jsonb -> 'accounts' -> 1 ->> 'password') ~ '^[0-9]{8}$', 'a graduated student gets a password too');
select is((select string_agg(student_no || ' ' || status || ' ' || balance, ', ' order by student_no) from students join accounts using (student_no)
  where student_no in ('g1', 'g2', 'n1')), 'g1 graduated 50, g2 graduated 0, n1 normal 0', 'graduated students open with their old balance');
select is((select count(*)::int from txns where type = 'opening' and student_no = 'g1'), 1, 'written as an opening transaction');
select is((select after from audit_log where action = 'roster.import' order by id desc limit 1),
  '{"created": 3, "updated": 0, "graduated": 2}', 'the import audit entry counts them');

select is(tests.roster($$[{"student_no":"x1","name":"未一","division":"primary","cohort":"P-1","class_no":1}]$$) ->> 'detail',
  '{"row": 1, "field": "cohort"}', 'a cohort two years from 一年级 is refused');
select is(tests.roster($$[{"student_no":"x1","name":"未一","division":"junior","cohort":"J3","class_no":1}]$$) ->> 'detail',
  '{"row": 1, "field": "cohort"}', 'and a junior cohort not yet in 七年级');

-- Existing student numbers: e1 normal and e2 frozen in 四年级; e3 graduated by hand in 四年级; e4 closed.
select tests.student('e1');
select tests.student('e2');  update students set status = 'frozen' where student_no = 'e2';
select tests.student('e3');  update students set status = 'graduated' where student_no = 'e3';
select tests.student('e4');  update students set status = 'closed' where student_no = 'e4';
select is(tests.roster($$[
  {"student_no":"e1","name":"学生e1","division":"primary","cohort":"P7","class_no":4},
  {"student_no":"e2","name":"学生e2","division":"primary","cohort":"P7","class_no":4},
  {"student_no":"e3","name":"学生e3","division":"primary","cohort":"P4","class_no":5},
  {"student_no":"e4","name":"学生e4","division":"primary","cohort":"P7","class_no":4},
  {"student_no":"g1","name":"毕一","division":"junior","cohort":"J7","class_no":3,"opening_balance":99}]$$),
  '{"created":0,"updated":5,"graduated":0,"accounts":[]}', 'five existing students updated');
select is((select string_agg(student_no || ' ' || status, ', ' order by student_no) from students where student_no in ('e1', 'e2', 'e3', 'e4', 'g1')),
  'e1 graduated, e2 graduated, e3 graduated, e4 closed, g1 normal',
  'a row past the grades graduates normal and frozen students; the same division and cohort keep a graduated one; a closed one stays closed; a graduated one in a new division is normal again');
select is((select row(class_no, division, balance)::text from students join accounts using (student_no) where student_no = 'g1'), '(3,junior,50)',
  'with the details of the row and the balance kept');
select is(tests.roster($$[{"student_no":"g1","name":"毕一","division":"junior","cohort":"J10","class_no":3}]$$) ->> 'updated', '1',
  'the next roster has g1 past 九年级');
select is((select status from students where student_no = 'g1'), 'graduated', 'so g1 graduates again');

-- 只显示入学年份 ----------------------------------------------------------------------------------------------------
-- e3 is in 四年级 by the cohort but graduated, e4 closed, n1 normal.
select is(tests.call(:'teller', $$select lookup_student('e3')$$) -> 'cohort', to_jsonb(:p4), 'lookup_student keeps the cohort');
select is(tests.call(:'teller', $$select jsonb_build_array(r -> 'grade', r -> 'class_label', r -> 'status') from lookup_student('e3') r$$),
  '[null, null, "graduated"]', 'and shows no grade or class for a graduated student');
select is(tests.call(:'teller', $$select jsonb_build_array(r -> 'grade', r -> 'class_label') from lookup_student('n1') r$$),
  '[4, "四年级(4)班"]', 'a normal one shows both');
select is(tests.call(:'teacher', $$select jsonb_agg(jsonb_build_array(student_no, s.cohort, s.grade, s.class_label) order by student_no)
  from students s where student_no in ('e3', 'e4', 'n1')$$),
  jsonb_build_array(jsonb_build_array('e3', :p4, null, null), jsonb_build_array('e4', :p7, null, null), jsonb_build_array('n1', :p4, 4, '四年级(4)班')),
  'the computed fields grade and class_label: none when graduated or closed');
update profiles set must_change_password = true where login_id in ('e3', 'n1');
select is(tests.call(:'teacher', $$select jsonb_agg(jsonb_build_array(a ->> 'student_no', a -> 'cohort', a -> 'class_label'))
  from jsonb_array_elements((select reissue_passwords('{e3,n1}')) -> 'accounts') a$$),
  jsonb_build_array(jsonb_build_array('e3', :p4, null), jsonb_build_array('n1', :p4, '四年级(4)班')), 'reissue_passwords as well');

-- A class row of the report keeps its name with graduated and closed students in it.
select tests.student('c1');
select tests.student('c2');  update students set status = 'closed' where student_no = 'c2';
select tests.call(:'acc', format('select bank_report(%L, %L, p_division => ''primary'', p_cohort => %s, p_class_no => 4)',
  app_private.cn_date(now()), app_private.cn_date(now()), :p4)) as report \gset
select is((select jsonb_agg(c -> 'class_label') from jsonb_array_elements(:'report'::jsonb -> 'classes') c), '["四年级(4)班"]',
  'one row for the class, by its name');
