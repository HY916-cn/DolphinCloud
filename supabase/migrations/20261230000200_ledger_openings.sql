-- 迁入期初余额 (PHASE-1.md §6.5, §9.3): the paper ledger's balances of students who already have accounts, one
-- `opening` per student, by `dolphin import-openings` only. Like the opening import_roster writes: no cash, no duty,
-- counted in total_in, dated now, so interest accrues from today and no past day is corrected.

-- p_rows: [{student_no, amount}], amount 1..1000000 HTB. The whole batch is checked first; a bad row fails it all:
-- INVALID_INPUT {row, field} (student_no missing or repeated in the batch, amount not such an integer),
-- STUDENT_NOT_FOUND {row}, ACCOUNT_CLOSED {row}. A student who has an opening already (of any amount, reversed or not)
-- is skipped, so running a batch again writes nothing more. p_check: check and count only, write nothing.
-- Returns {"check", "written", "skipped", "total", "skipped_student_nos"}: total is the sum written (or to be written).
create function app_private.import_openings(p_rows jsonb, p_check boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_check boolean := coalesce(p_check, false);
  v_system uuid := app_private.system_user();
  v_row jsonb;
  v_index integer := 0;
  v_no text;
  v_nos text[] := '{}';
  v_amounts integer[] := '{}';
  v_status text;
  v_skipped text[];
  v_written integer := 0;
  v_total bigint := 0;
  v_after integer;
  i integer;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    perform app_private.fail('INVALID_INPUT', '{"field":"rows"}');
  end if;
  -- The jobs' lock, as manual_entry: run_daily and this wait for each other.
  perform 1 from public.job_runs where job = 'daily' for update;
  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_index := v_index + 1;
    v_no := case when jsonb_typeof(v_row -> 'student_no') = 'string' then nullif(trim(v_row ->> 'student_no'), '') end;
    if v_no is null or v_no = any(v_nos) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'student_no'));
    end if;
    if not app_private.json_int_between(v_row -> 'amount', 1, 1000000) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'amount'));
    end if;
    v_nos := v_nos || v_no;
    v_amounts := v_amounts || (v_row ->> 'amount')::numeric::integer;
  end loop;
  -- Accounts locked in student_no order, then the status read, as close_accounts does.
  perform 1 from public.accounts where student_no = any(v_nos) order by student_no for update;
  for i in 1 .. cardinality(v_nos) loop
    select status into v_status from public.students where student_no = v_nos[i];
    if not found then
      perform app_private.fail('STUDENT_NOT_FOUND', jsonb_build_object('row', i));
    elsif v_status = 'closed' then
      perform app_private.fail('ACCOUNT_CLOSED', jsonb_build_object('row', i));
    end if;
  end loop;
  v_skipped := array(select u.sno from unnest(v_nos) with ordinality u(sno, k)
    where exists (select 1 from public.txns t where t.student_no = u.sno and t.type = 'opening') order by u.k);
  for i in select k from unnest(v_nos) with ordinality u(sno, k) where u.sno <> all(v_skipped) order by u.sno loop
    if not v_check then
      update public.accounts set balance = balance + v_amounts[i], total_in = total_in + v_amounts[i], updated_at = now()
      where student_no = v_nos[i] returning balance into v_after;
      insert into public.txns (id, type, student_no, amount, balance_delta, balance_after, operator_id, device_id)
      values (gen_random_uuid(), 'opening', v_nos[i], v_amounts[i], v_amounts[i], v_after, v_system, null);
    end if;
    v_written := v_written + 1;
    v_total := v_total + v_amounts[i];
  end loop;
  if not v_check then
    perform app_private.log_system('ledger.openings',
      jsonb_build_object('students', v_written, 'total', v_total, 'skipped', to_jsonb(v_skipped)));
  end if;
  return jsonb_build_object('check', v_check, 'written', v_written, 'skipped', cardinality(v_skipped), 'total', v_total,
    'skipped_student_nos', to_jsonb(v_skipped));
end
$$;
revoke all on function app_private.import_openings(jsonb, boolean) from public, anon, authenticated;
