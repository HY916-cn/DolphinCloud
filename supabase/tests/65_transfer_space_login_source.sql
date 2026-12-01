-- 文件传输's 5 GB counts bytes that are there (PHASE-2.md §16.4), and the sign-in lockout counts by login and source IP
-- (PHASE-1.md §5.5).
\ir helpers/setup.psql

select tests.staff('ops', 'sysadmin') as ops \gset
select tests.staff('t1', 'teller') as t1 \gset
select tests.student('s1') as s1 \gset
select tests.student('s2') as s2 \gset

-- Runs sql as anon from p_ip: its jsonb result, or {"error","detail"}.
create function tests.anon(p_sql text, p_ip text default '203.0.113.1') returns jsonb language plpgsql as $$
declare
  v_result jsonb;
  v_detail text;
begin
  perform set_config('request.headers', json_build_object('x-forwarded-for', p_ip)::text, true);
  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
    execute p_sql into v_result;
    perform set_config('role', 'none', true);
    return v_result;
  exception when others then
    get stacked diagnostics v_detail = pg_exception_detail;
    return jsonb_build_object('error', sqlerrm, 'detail', v_detail);
  end;
end $$;
-- A send of one file of p_size bytes from p_ip.
create function tests.send(p_size bigint, p_ip text) returns jsonb language sql as $$
  select tests.anon(format('select create_transfer(%L)', jsonb_build_array(jsonb_build_object('name', 'a', 'size', p_size))), p_ip)
$$;
create function tests.upload(p_send jsonb, p_size bigint) returns void language sql as $$
  insert into storage.objects (bucket_id, name, metadata)
  values ('transfers', (p_send ->> 'id') || '/1', jsonb_build_object('size', p_size))
$$;
create function tests.finish(p_send jsonb) returns jsonb language sql as $$
  select tests.anon(format('select finish_transfer(%L)', p_send ->> 'id'))
$$;

-- 文件传输: declared sizes reserve nothing ------------------------------------------------------------------------

select ok(not has_function_privilege('anon', 'app_private.transfer_space()', 'execute')
  and not has_function_privilege('authenticated', 'app_private.transfer_space()', 'execute'), 'the API cannot call transfer_space');
select is(app_private.transfer_space(), 0::bigint, 'nothing sent, nothing taken');

select is((select count(*) from generate_series(1, 30) i
    where tests.anon('select create_transfer(''[{"name":"a","size":104857600},{"name":"b","size":104857600}]'')',
      '192.0.2.' || (i % 3 + 1)) ? 'id'), 30::bigint,
  '30 sends of 200 MB declared from 3 IPs (6 GB)');
select is(app_private.transfer_space(), 0::bigint, 'take no space while nothing is uploaded');
select ok(tests.anon('select create_transfer(''[{"name":"a","size":104857600},{"name":"b","size":104857600}]'')', '192.0.2.9') ? 'id',
  'so anyone else still sends 200 MB');

select tests.send(1000, '192.0.2.10') as a \gset
select tests.upload(:'a'::jsonb, 400);
select is(app_private.transfer_space(), 400::bigint, 'an uploaded file counts with the size Storage has');
select is(tests.finish(:'a'::jsonb) ->> 'error', 'TRANSFER_INCOMPLETE', 'a file short of its declared size is not finished');
update storage.objects set metadata = '{"size":1000}' where name = (:'a'::jsonb ->> 'id') || '/1';
select tests.finish(:'a'::jsonb) as a_done \gset
select ok(:'a_done'::jsonb ->> 'code' ~ '^[0-9]{4}$', 'uploaded in full: a code');
select is(app_private.transfer_space(), 1000::bigint, 'a transfer with a code counts its total, its file once');
update transfers set created_at = created_at - interval '2 hours' where code is null;
select is(app_private.transfer_space(), 1000::bigint, 'files of a send past its 2 hours do not count');

-- create_transfer refuses past 5 GB of what is there.
insert into transfers (total, code, ready_at, expires_at)
select 5368709120 - 1000 - 300, (select lpad(c::text, 4, '0') from generate_series(0, 9999) c
    where not exists (select 1 from transfers t where t.code = lpad(c::text, 4, '0')) limit 1), now(), now() + interval '1 day'
returning id as full \gset
select tests.send(200, '192.0.2.11') as b \gset
select tests.send(200, '192.0.2.12') as c \gset
select ok(:'b'::jsonb ? 'id' and :'c'::jsonb ? 'id', 'two sends of 200 bytes start with 300 free');
select tests.upload(:'b'::jsonb, 200);
select is(tests.send(101, '192.0.2.13') ->> 'error', 'STORAGE_FULL', 'with one uploaded, 101 more bytes do not fit');
select ok(tests.send(100, '192.0.2.13') ? 'id', '100 do');

-- finish_transfer checks the space again: the transfers with a code and this one.
select ok(tests.finish(:'b'::jsonb) ->> 'code' ~ '^[0-9]{4}$', 'the first to finish takes the space');
select tests.upload(:'c'::jsonb, 200);
select is(tests.finish(:'c'::jsonb), '{"error": "STORAGE_FULL", "detail": "{}"}', 'the second no longer fits: STORAGE_FULL');
select is((select code from transfers where id = (:'c'::jsonb ->> 'id')::uuid), null, 'and has no code');
select ok(exists (select 1 from storage.objects where name = (:'c'::jsonb ->> 'id') || '/1'), 'its file stays for a later try');
update transfers set total = total - 100 where id = :'full';
select ok(tests.finish(:'c'::jsonb) ->> 'code' ~ '^[0-9]{4}$', 'with space freed within its 2 hours, it finishes');
select is(app_private.transfer_space(), 5368709120::bigint, 'and counts in the space: 5 GB taken');
select is(tests.anon('select create_transfer(''[]'', ''hi'')', '192.0.2.14') ->> 'error', null, 'a text takes no space');

-- Sign-in lockout by login and source IP ----------------------------------------------------------------------------

create function tests.attempt(p_user uuid, p_valid boolean, p_ip text) returns text language sql as $$
  select public.hook_password_verification_attempt(jsonb_build_object('user_id', p_user, 'valid', p_valid,
    'metadata', jsonb_build_object('name', 'password-verification', 'ip_address', p_ip))) ->> 'decision'
$$;

select is(array(select tests.attempt(:'s1', false, '198.51.100.1') from generate_series(1, 5)),
  '{continue,continue,continue,continue,reject}', 'five wrong passwords from one IP lock the login there');
select is(tests.attempt(:'s1', true, '198.51.100.1'), 'reject', 'from that IP even the right password is refused');
select is(tests.attempt(:'s1', true, '198.51.100.2'), 'continue', 'from another IP the right password signs in');
select is((select array_agg(ip order by ip) from app_private.login_attempts where user_id = :'s1'), '{198.51.100.1}',
  'and leaves the locked IP locked');
select is(array(select tests.attempt(:'s1', false, '198.51.100.2') from generate_series(1, 4)),
  '{continue,continue,continue,continue}', 'another IP has its own count');
select is(tests.attempt(:'s1', true, '198.51.100.2'), 'continue', 'a right password there clears it');
select is((select array_agg(ip order by ip) from app_private.login_attempts where user_id = :'s1'), '{198.51.100.1}',
  'only its own');
select is((select after from audit_log where actor_id = :'s1' and action = 'login.locked' order by id desc limit 1) - 'locked_until',
  '{"ip": "198.51.100.1", "valid": true}', 'login.locked records the IP');
select is((select after - 'locked_until' from audit_log where actor_id = :'s1' and action = 'login.failed' order by id limit 1),
  '{"ip": "198.51.100.1", "failures": 1}', 'so does login.failed');
select is(public.hook_password_verification_attempt(jsonb_build_object('user_id', :'s2', 'valid', false)),
  '{"decision":"continue"}', 'an event without an IP counts under none');
select is((select ip from app_private.login_attempts where user_id = :'s2'), '', 'as before');

update app_private.login_attempts set locked_until = now() - interval '1 second' where user_id = :'s1';
select is(tests.attempt(:'s1', true, '198.51.100.1'), 'continue', 'after 15 minutes the IP signs in again');

select is(array(select tests.attempt(:'s1', false, '198.51.100.1') from generate_series(1, 5))
  || array(select tests.attempt(:'s1', false, '198.51.100.2') from generate_series(1, 5)),
  '{continue,continue,continue,continue,reject,continue,continue,continue,continue,reject}', 'locked from two IPs');
select tests.call(:'ops', format($$select reset_password(%L)$$, :'s1'));
select is((select count(*)::int from app_private.login_attempts where user_id = :'s1'), 0, 'reset_password clears every IP');

-- bind_salary_account counts the student's password by the caller's IP.
select set_config('request.headers', '{"x-forwarded-for":"198.51.100.7"}', true);
select is(array(select tests.call(:'t1', $$select bind_salary_account(auth.uid(), 's2', 'wrong')$$) ->> 'error' from generate_series(1, 5)),
  '{WRONG_PASSWORD,WRONG_PASSWORD,WRONG_PASSWORD,WRONG_PASSWORD,LOGIN_LOCKED}', 'five wrong passwords lock the student login from that IP');
select is(tests.call(:'t1', $$select bind_salary_account(auth.uid(), 's2', '123456')$$) ->> 'error', 'LOGIN_LOCKED', 'even with the right one');
select is(tests.attempt(:'s2', true, '198.51.100.8'), 'continue', 'the student still signs in from another IP');
select set_config('request.headers', '{"x-forwarded-for":"198.51.100.8"}', true);
select is(tests.call(:'t1', $$select bind_salary_account(auth.uid(), 's2', '123456')$$) ->> 'account', 's2', 'and the teller binds from another');
select is((select array_agg(ip order by ip) from app_private.login_attempts where user_id = :'s2'), '{"",198.51.100.7}',
  'the locked IP stays locked');

select * from finish();
rollback;
