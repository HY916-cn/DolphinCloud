-- Sign-in lockout by login and source (PHASE-1.md §5.5): 5 wrong passwords within 15 minutes from one IP lock that login
-- from that IP for 15 minutes; the same login from another IP is not affected, so someone who knows a login name can no
-- longer keep its owner out from elsewhere. The IP is Auth's (metadata.ip_address of the hook's event, from the
-- X-Forwarded-For Caddy sets) at sign-in, and PostgREST's (app_private.client_ip()) for a student's password checked
-- by bind_salary_account. A right password clears the count of its own IP; reset_password, reissue_passwords and
-- dolphin reset-admin clear every IP's (they delete by user_id, as before). Rows written before this have ip ''.

alter table app_private.login_attempts add column ip text not null default '';
alter table app_private.login_attempts drop constraint login_attempts_pkey;
alter table app_private.login_attempts add primary key (user_id, ip);

-- hook_password_verification_attempt as in 20261102000800_login_hook_no_user.sql, counted and locked by user_id and the
-- event's metadata.ip_address ('' when Auth gives none). login.failed and login.locked record the IP.
create or replace function public.hook_password_verification_attempt(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (event ->> 'user_id')::uuid;
  v_valid boolean := (event ->> 'valid')::boolean;
  v_ip text := coalesce(event #>> '{metadata,ip_address}', '');
  v_locked timestamptz := (select locked_until from app_private.login_attempts where user_id = v_uid and ip = v_ip);
  v_failures integer;
begin
  -- Auth only asks about a login it found; without one there is nothing to count, and Auth answers by itself.
  if v_uid is null then
    return '{"decision":"continue"}';
  end if;
  if v_locked > now() then
    insert into public.audit_log (actor_id, action, target, after)
    values (v_uid, 'login.locked', 'profiles:' || v_uid,
      jsonb_strip_nulls(jsonb_build_object('valid', v_valid, 'locked_until', v_locked, 'ip', nullif(v_ip, ''))));
    return '{"decision":"reject","message":"LOGIN_LOCKED"}';
  end if;
  if v_valid then
    delete from app_private.login_attempts where user_id = v_uid and ip = v_ip;
    insert into public.audit_log (actor_id, action, target) values (v_uid, 'login.ok', 'profiles:' || v_uid);
    return '{"decision":"continue"}';
  end if;

  insert into app_private.login_attempts as a (user_id, ip, failures) values (v_uid, v_ip, array[now()])
  on conflict (user_id, ip) do update
    set failures = array(select f from unnest(a.failures) f where f > now() - interval '15 minutes') || now()
  returning cardinality(failures) into v_failures;
  if v_failures >= 5 then
    update app_private.login_attempts set failures = '{}', locked_until = now() + interval '15 minutes'
    where user_id = v_uid and ip = v_ip returning locked_until into v_locked;
  else
    v_locked := null;
  end if;
  insert into public.audit_log (actor_id, action, target, after)
  values (v_uid, 'login.failed', 'profiles:' || v_uid,
    jsonb_strip_nulls(jsonb_build_object('failures', v_failures, 'locked_until', v_locked, 'ip', nullif(v_ip, ''))));
  -- The 5th wrong password already answers LOGIN_LOCKED, so the user learns about the lock at once.
  if v_locked is not null then
    return '{"decision":"reject","message":"LOGIN_LOCKED"}';
  end if;
  return '{"decision":"continue"}';
end
$$;

-- login_failed as in 20261104000100_attendance.sql, counted by user_id and the caller's IP.
create or replace function app_private.login_failed(p_uid uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_ip text := coalesce(app_private.client_ip(), '');
  v_failures integer;
  v_locked timestamptz;
begin
  insert into app_private.login_attempts as a (user_id, ip, failures) values (p_uid, v_ip, array[now()])
  on conflict (user_id, ip) do update
    set failures = array(select f from unnest(a.failures) f where f > now() - interval '15 minutes') || now()
  returning cardinality(failures) into v_failures;
  if v_failures >= 5 then
    update app_private.login_attempts set failures = '{}', locked_until = now() + interval '15 minutes'
    where user_id = p_uid and ip = v_ip returning locked_until into v_locked;
  end if;
  perform app_private.log('payroll.wrong_password', 'profiles:' || p_uid, null,
    jsonb_strip_nulls(jsonb_build_object('failures', v_failures, 'locked_until', v_locked)));
  return v_locked;
end
$$;

-- bind_salary_account as in 20261122000000_staff_attendance.sql, with the student login's lock and count of the
-- caller's IP.
create or replace function public.bind_salary_account(p_user_id uuid, p_student_no text, p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller', 'accountant', 'storekeeper', 'teacher', 'sysadmin');
  v_student public.students;
  v_hash text;
  v_ip text := coalesce(app_private.client_ip(), '');
begin
  if p_user_id is distinct from v_me then
    perform app_private.forbid_president();
    if not (app_private.has_role('teacher') or app_private.has_role('sysadmin')) then
      perform app_private.fail('FORBIDDEN', '{"roles":["teacher","sysadmin"]}', '42501');
    end if;
  end if;
  perform app_private.payroll_role(p_user_id);
  if p_user_id is distinct from v_me then
    perform app_private.bind_salary(p_user_id, p_student_no);
    return jsonb_build_object('user_id', p_user_id, 'account', p_student_no,
      'name', (select name from public.students where student_no = p_student_no));
  end if;
  select * into v_student from public.students where student_no = p_student_no;
  if not found or v_student.user_id is null then
    perform app_private.fail('STUDENT_NOT_FOUND');
  end if;
  if v_student.status <> 'normal' then
    perform app_private.fail('STUDENT_INACTIVE', jsonb_build_object('status', v_student.status));
  end if;
  if (select locked_until from app_private.login_attempts where user_id = v_student.user_id and ip = v_ip) > now() then
    return '{"error":"LOGIN_LOCKED"}';
  end if;
  select encrypted_password into v_hash from auth.users where id = v_student.user_id;
  if p_password is null or v_hash is null or public.crypt(p_password, v_hash) <> v_hash then
    return jsonb_build_object('error', case when app_private.login_failed(v_student.user_id) is null then 'WRONG_PASSWORD' else 'LOGIN_LOCKED' end);
  end if;
  if exists (select 1 from public.staff_payroll where account = p_student_no and user_id <> p_user_id) then
    perform app_private.fail('ALREADY_EXISTS', '{"field":"account"}');
  end if;
  delete from app_private.login_attempts where user_id = v_student.user_id and ip = v_ip;
  insert into public.staff_payroll as s (user_id, account) values (p_user_id, p_student_no)
  on conflict (user_id) do update set account = excluded.account where s.account is distinct from excluded.account;
  return jsonb_build_object('user_id', p_user_id, 'account', p_student_no, 'name', v_student.name);
end
$$;
