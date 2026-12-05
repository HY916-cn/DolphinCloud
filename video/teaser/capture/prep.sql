-- Demo data for the teaser recordings, loaded on top of supabase/seed.sql in a throwaway container only.
begin;
do $$
declare
  v_teacher uuid := (select id from public.profiles where login_id = 'admin');
  v_teller uuid := (select id from public.profiles where login_id = 'teller01');
  v_row record; v_uid uuid; v_doll uuid;
begin
  insert into public.terms (name, starts_on, ends_on)
    values ('2026 秋季学期', app_private.cn_date(now()) - 90, app_private.cn_date(now()) + 40);
  for v_row in select * from (values
      ('20260011', '陈一诺', 'primary', 4, 2, 640), ('20260012', '刘子涵', 'primary', 5, 1, 960),
      ('20260013', '赵思琪', 'primary', 3, 3, 455), ('20260014', '黄梓轩', 'primary', 6, 2, 1120),
      ('20260015', '周雨桐', 'primary', 4, 1, 380), ('20260016', '吴浩然', 'primary', 5, 3, 820),
      ('20260017', '徐可欣', 'primary', 6, 1, 705), ('20260018', '孙博文', 'junior', 7, 2, 1530),
      ('20260019', '林嘉怡', 'junior', 8, 1, 1210), ('20260020', '何俊杰', 'junior', 9, 2, 890)) s(no, name, division, g, class_no, opening)
  loop
    v_uid := app_private.create_login(v_row.no || '@student.dolphin.internal', 'a12345678');
    insert into public.profiles (id, login_kind, login_id, display_name) values (v_uid, 'student', v_row.no, v_row.name);
    insert into public.students (student_no, user_id, name, division, cohort, class_no)
    values (v_row.no, v_uid, v_row.name, v_row.division,
            app_private.grade_of(v_row.division, 0) - (v_row.g - case when v_row.division = 'junior' then 6 else 0 end), v_row.class_no);
    insert into public.accounts (student_no, balance, total_in) values (v_row.no, v_row.opening, v_row.opening);
    insert into public.txns (id, type, student_no, amount, balance_delta, balance_after, operator_id, created_at)
    values (gen_random_uuid(), 'opening', v_row.no, v_row.opening, v_row.opening, v_row.opening, v_teacher, now() - interval '80 days');
  end loop;

  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher)::text, true);
  v_doll := (public.upsert_product(null, '海豚玩偶', 30, 12, '文创', null, true) ->> 'id')::uuid;
  perform public.stock_in(v_doll, 20, '首批');
  perform public.stock_in((public.upsert_product(null, '海浪帆布袋', 25, 10, '文创', null, true) ->> 'id')::uuid, 20, '首批');
  perform public.stock_in((public.upsert_product(null, '海豚笔记本', 12, 5, '文具', null, true) ->> 'id')::uuid, 40, '首批');
  perform public.stock_in((public.upsert_product(null, '海豚贴纸', 5, 2, '文具', null, true) ->> 'id')::uuid, 60, '首批');
  perform public.stock_in((public.upsert_product(null, '海豚钥匙扣', 15, 6, '文创', null, true) ->> 'id')::uuid, 25, '首批');

  perform set_config('request.jwt.claims', json_build_object('sub', v_teller)::text, true);
  perform public.deposit(gen_random_uuid(), '20260001', '{"10":50}');
  perform public.deposit(gen_random_uuid(), '20260001', '{"10":40}');
  perform public.deposit(gen_random_uuid(), '20260001', '{"10":27,"2":1}');
  perform public.deposit(gen_random_uuid(), '20260011', '{"10":6}');
  perform public.deposit(gen_random_uuid(), '20260014', '{"10":8,"5":2}');
  perform public.deposit(gen_random_uuid(), '20260018', '{"10":12}');
end
$$;
-- 张小明: a good credit record, and some interest already paid in over the past weeks.
update public.credit_scores set score = 780 where student_no = '20260001';
commit;
