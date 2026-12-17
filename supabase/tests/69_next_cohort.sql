-- 下一学年的新生 (PHASE-1.md §5.2, §6.5): a roster brings in the cohort that starts 一年级 or 七年级 on the next
-- promotion_date; it shows the cohort only until then; a later cohort is refused; a 六年级 student moving up to 初中部
-- under the same number stays normal through the daily job on the eve of promotion_date.
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset
select tests.staff('t1', 'teller') as teller \gset

-- With promotion_date 09-01, the 2027 cohort is not in a grade on 31 August 2027 and in 一年级 / 七年级 from 1 September.
select is(array[app_private.student_grade('primary', 2027, 'normal', '2027-08-31'), app_private.student_grade('junior', 2027, 'normal', '2027-08-31')],
  array[null, null]::integer[], 'the 2027 cohort has no grade on 31 August 2027');
select is(array[app_private.student_class_label('primary', 2027, 1, 'normal', '2027-08-31'),
    app_private.student_class_label('junior', 2027, 1, 'normal', '2027-08-31')], array[null, null]::text[], 'nor a class');
select is(array[app_private.student_class_label('primary', 2027, 1, 'normal', '2027-09-01'),
    app_private.student_class_label('junior', 2027, 1, 'normal', '2027-09-01')], array['一年级(1)班', '七年级(1)班'],
  'from 1 September: 一年级(1)班 and 七年级(1)班');

-- Today is the eve of promotion_date: promotion_date is tomorrow. np / nj are the cohorts that start 一年级 / 七年级 tomorrow.
update settings set value = to_jsonb(to_char(app_private.cn_date(now()) + 1, 'MM-DD')) where key = 'promotion_date';
select app_private.cn_date(now()) as today, app_private.cn_date(now()) + 1 as tomorrow,
  app_private.grade_of('primary', 0) as np, app_private.grade_of('junior', 0) - 6 as nj \gset
select is(array[app_private.grade_of('primary', :np), app_private.grade_of('junior', :nj),
    app_private.grade_of('primary', :np, :'tomorrow'), app_private.grade_of('junior', :nj, :'tomorrow')],
  array[0, 6, 1, 7], 'np and nj start 一年级 and 七年级 tomorrow');

create function tests.roster(p_rows jsonb) returns jsonb language sql as $$
  select tests.call((select id from profiles where login_id = 'teacher'), format('select import_roster(%L)', p_rows))
$$;

-- 导入下一学年的新生 -----------------------------------------------------------------------------------------------
select tests.roster(jsonb_build_array(
  jsonb_build_object('student_no', 'n1', 'name', '新一', 'division', 'primary', 'cohort', :np, 'class_no', 1, 'opening_balance', 20),
  jsonb_build_object('student_no', 'n2', 'name', '新二', 'division', 'junior', 'cohort', :nj, 'class_no', 2))) as imported \gset
select is(:'imported'::jsonb - 'accounts', '{"created":2,"updated":0,"graduated":0}', 'the next year''s cohorts import, as normal accounts');
select is((:'imported'::jsonb -> 'accounts' -> 0) - 'password', jsonb_build_object('student_no', 'n1', 'name', '新一',
  'division', 'primary', 'cohort', :np, 'class_no', 1, 'class_label', null, 'status', 'normal'), 'the cohort, no class yet');
select is((:'imported'::jsonb -> 'accounts' -> 1) ->> 'class_label', null, 'a junior one too');
select is((select string_agg(student_no || ' ' || status || ' ' || balance, ', ' order by student_no) from students join accounts using (student_no)
  where student_no in ('n1', 'n2')), 'n1 normal 20, n2 normal 0', 'normal, with the opening balance');

select is(tests.call(:'teacher', $$select jsonb_agg(jsonb_build_array(student_no, s.grade, s.class_label) order by student_no)
  from students s where student_no in ('n1', 'n2')$$), '[["n1", null, null], ["n2", null, null]]',
  'the computed fields grade and class_label are null before promotion_date');
select is(tests.call(:'teller', $$select jsonb_build_array(r -> 'cohort', r -> 'grade', r -> 'class_label', r -> 'status') from lookup_student('n2') r$$),
  jsonb_build_array(:nj, null, null, 'normal'), 'lookup_student: the cohort, no grade or class');
select is((select array_agg(app_private.student_class_label(division, cohort, class_no, status, :'tomorrow') order by student_no)
  from students where student_no in ('n1', 'n2')), array['一年级(1)班', '七年级(2)班'], 'from promotion_date: 一年级(1)班 and 七年级(2)班');
select is((select array_agg(app_private.student_grade(division, cohort, status, :'tomorrow') order by student_no)
  from students where student_no in ('n1', 'n2')), array[1, 7], 'and grades 1 and 7');

select is(tests.roster(jsonb_build_array(jsonb_build_object('student_no', 'x1', 'name', '未一', 'division', 'primary',
  'cohort', :np + 1, 'class_no', 1))) ->> 'detail', '{"row": 1, "field": "cohort"}', 'a primary cohort a year later is refused');
select is(tests.roster(jsonb_build_array(jsonb_build_object('student_no', 'x1', 'name', '未一', 'division', 'junior',
  'cohort', :nj + 1, 'class_no', 1))) ->> 'detail', '{"row": 1, "field": "cohort"}', 'and a junior one');
select is((select count(*)::int from students where student_no = 'x1'), 0, 'and nothing is imported');

-- 已有学号 ---------------------------------------------------------------------------------------------------------
-- p6 and q6 are in 六年级 (cohort np − 6): p6 comes back in the 初中部 roster under the same number, q6 does not.
-- g1 graduated by hand comes back as next year's 七年级; g2 graduated with the next year's cohort comes back unchanged.
select tests.student('p6', 0, null, 'primary', :np - 6);
select tests.student('q6', 0, null, 'primary', :np - 6);
select tests.student('g1', 0, null, 'primary', :np - 6);  update students set status = 'graduated' where student_no = 'g1';
select tests.student('g2', 0, null, 'junior', :nj);       update students set status = 'graduated' where student_no = 'g2';
select is(tests.roster(jsonb_build_array(
  jsonb_build_object('student_no', 'p6', 'name', '学生p6', 'division', 'junior', 'cohort', :nj, 'class_no', 3),
  jsonb_build_object('student_no', 'g1', 'name', '学生g1', 'division', 'junior', 'cohort', :nj, 'class_no', 3),
  jsonb_build_object('student_no', 'g2', 'name', '学生g2', 'division', 'junior', 'cohort', :nj, 'class_no', 4))),
  '{"created":0,"updated":3,"graduated":0,"accounts":[]}', 'three existing students updated');
select is((select string_agg(student_no || ' ' || division || ' ' || status, ', ' order by student_no) from students
  where student_no in ('p6', 'g1', 'g2')), 'g1 junior normal, g2 junior graduated, p6 junior normal',
  'p6 stays normal in 初中部; a graduated one with a new division and cohort is normal again; one with the same stays graduated');

-- The daily job on the eve of promotion_date graduates the 六年级 student who did not move up, not p6.
select is(app_private.graduate_students(:'today'), 1, 'the daily job on the eve graduates one student');
select is((select string_agg(student_no || ' ' || status, ', ' order by student_no) from students where student_no in ('p6', 'q6', 'n1', 'n2')),
  'n1 normal, n2 normal, p6 normal, q6 graduated', 'q6, not p6 nor the new students');
select is((select app_private.student_class_label(division, cohort, class_no, status, :'tomorrow') from students where student_no = 'p6'),
  '七年级(3)班', 'p6 shows 七年级 from promotion_date');

-- 手动改状态 -------------------------------------------------------------------------------------------------------
select is(tests.call(:'teacher', $$select set_student_status('n2', 'frozen')$$) ->> 'status', 'frozen', 'a next year''s student can be frozen');
select is(tests.call(:'teacher', $$select set_student_status('n2', 'graduated')$$) ->> 'status', 'graduated', 'graduated');
select is(tests.call(:'teacher', $$select set_student_status('n2', 'normal')$$) ->> 'status', 'normal', 'and made normal again');
select is(count(*)::int, 0, 'the ledger checks out') from app_private.check_balances();

