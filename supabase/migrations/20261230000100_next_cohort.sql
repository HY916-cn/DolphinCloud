-- 下一学年的新生 (PHASE-1.md §5.2, §6.5): a roster may bring in the cohort that starts the division's first grade on the
-- next promotion_date (小学部 一年级, 初中部 七年级), at any time of year. Such a student is normal and shows the cohort
-- only until promotion_date; a later cohort is still refused.

-- import_roster as in 20261230000000_graduation.sql. A cohort past the division's grades imports as graduated; one more
-- than a year before the division's first grade is refused; the next year's cohort counts as within the grades.
create or replace function public.import_roster(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' set statement_timeout = '60s' as $$
declare
  v_me uuid := app_private.require_role('teacher');
  v_row jsonb;
  v_index integer := 0;
  v_no text;
  v_name text;
  v_division text;
  v_cohort integer;
  v_class integer;
  v_opening integer;
  v_past boolean;
  v_old public.students;
  v_status text;
  v_uid uuid;
  v_password text;
  v_created jsonb := '[]';
  v_updated integer := 0;
  v_graduated integer := 0;
begin
  perform app_private.forbid_president();
  if jsonb_typeof(p_rows) is distinct from 'array' then
    perform app_private.fail('INVALID_INPUT', '{"field":"rows"}');
  end if;
  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_index := v_index + 1;
    v_no := nullif(trim(v_row ->> 'student_no'), '');
    v_name := nullif(trim(v_row ->> 'name'), '');
    v_division := v_row ->> 'division';
    if coalesce(v_no, '') !~ '^[A-Za-z0-9_-]{1,32}$' or v_name is null or coalesce(v_division, '') not in ('primary', 'junior')
       or not app_private.json_int_between(v_row -> 'class_no', 1, 99) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index));
    end if;
    if not app_private.json_int_between(v_row -> 'cohort', 2000, 2100) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'cohort'));
    end if;
    v_cohort := (v_row ->> 'cohort')::integer;
    v_past := app_private.past_division(v_division, v_cohort);
    if app_private.grade_of(v_division, v_cohort) < 6 * (v_division = 'junior')::integer then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'cohort'));
    end if;
    v_class := (v_row ->> 'class_no')::integer;
    if jsonb_typeof(v_row -> 'opening_balance') is distinct from 'null' and v_row ? 'opening_balance'
       and not app_private.json_int_between(v_row -> 'opening_balance', 0, 1000000) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'opening_balance'));
    end if;
    v_opening := case when jsonb_typeof(v_row -> 'opening_balance') = 'number' then (v_row ->> 'opening_balance')::integer else 0 end;

    select * into v_old from public.students where student_no = v_no;
    if found then
      v_status := case
        when v_old.status = 'closed' then v_old.status
        when v_past and v_old.status in ('normal', 'frozen') then 'graduated'
        when not v_past and v_old.status = 'graduated' and (v_old.division, v_old.cohort) is distinct from (v_division, v_cohort)
          then 'normal'
        else v_old.status end;
      update public.students set name = v_name, division = v_division, cohort = v_cohort, class_no = v_class, status = v_status
      where student_no = v_no
        and (name, division, cohort, class_no, status) is distinct from (v_name, v_division, v_cohort, v_class, v_status);
      update public.profiles set display_name = v_name where id = v_old.user_id and display_name <> v_name;
      v_updated := v_updated + 1;
      continue;
    end if;

    v_status := case when v_past then 'graduated' else 'normal' end;
    v_password := app_private.new_password('student');
    v_uid := app_private.create_login(v_no || '@student.dolphin.internal', v_password);
    insert into public.profiles (id, login_kind, login_id, display_name) values (v_uid, 'student', v_no, v_name);
    insert into public.students (student_no, user_id, name, division, cohort, class_no, status)
    values (v_no, v_uid, v_name, v_division, v_cohort, v_class, v_status);
    insert into public.accounts (student_no, balance, total_in) values (v_no, v_opening, v_opening);
    if v_opening > 0 then
      insert into public.txns (id, type, student_no, amount, balance_delta, balance_after, operator_id, device_id)
      values (gen_random_uuid(), 'opening', v_no, v_opening, v_opening, v_opening, v_me, app_private.request_header('x-device-id'));
    end if;
    v_graduated := v_graduated + case when v_past then 1 else 0 end;
    v_created := v_created || jsonb_build_object('student_no', v_no, 'name', v_name, 'division', v_division, 'cohort', v_cohort,
      'class_no', v_class, 'class_label', app_private.student_class_label(v_division, v_cohort, v_class, v_status),
      'status', v_status, 'password', v_password);
  end loop;
  perform app_private.log('roster.import', null, null,
    jsonb_build_object('created', jsonb_array_length(v_created), 'updated', v_updated, 'graduated', v_graduated));
  return jsonb_build_object('created', jsonb_array_length(v_created), 'updated', v_updated, 'graduated', v_graduated,
    'accounts', v_created);
end
$$;
