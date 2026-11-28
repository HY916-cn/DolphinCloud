-- 文件传输 with a text (PHASE-2.md §16.4): up to 10,000 characters, trimmed, with or without files; a text alone has
-- nothing to upload and counts towards the 10 sends an hour, not the space; the receiver gets it, the bank admin its
-- length alone, and it goes with its transfer.
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset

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
create function tests.create(p_files jsonb, p_text text, p_ip text default '203.0.113.1') returns jsonb language sql as $$
  select tests.anon(format('select create_transfer(%L, %L)', p_files, p_text), p_ip)
$$;

-- What a sender may send ---------------------------------------------------------------------------------------------

select is(tests.create('[]', t) ->> 'detail', '{"field": "files"}', 'no files and ' || why || ': INVALID_INPUT files')
from (values (null, 'no text'), ('', 'an empty text'), (E' \t\r\n　  ', 'white space alone')) x(t, why);
select is(tests.anon('select create_transfer(''[]'')') ->> 'detail', '{"field": "files"}', 'p_text may be left out');
select is(tests.create('[]', repeat('字', 10001)), '{"error": "INVALID_INPUT", "detail": "{\"max\": 10000, \"field\": \"text\"}"}',
  '10,001 characters: INVALID_INPUT text, with the limit');
select is(tests.create('[{"name":"a","size":1}]', repeat('a', 10001)) ->> 'detail', '{"max": 10000, "field": "text"}', 'with files too');
select is(tests.create('{}', 'x') ->> 'detail', '{"field": "files"}', 'files not a list: INVALID_INPUT files, text or not');

select tests.create('[]', E'  \n' || repeat('🐬', 9996) || E'\n第二行\t \n', '192.0.2.1') as created \gset
select is(:'created'::jsonb - 'id', jsonb_build_object('upload_until', now() + interval '2 hours', 'files', '[]'::jsonb),
  'a text alone, 10,000 characters once trimmed (emoji count as one): files []');
select is((select row(total, text)::text from transfers where id = (:'created'::jsonb ->> 'id')::uuid),
  row(0::bigint, repeat('🐬', 9996) || E'\n第二行')::text, 'stored trimmed at both ends, its lines kept; no bytes');

-- Finishing and receiving --------------------------------------------------------------------------------------------

select tests.anon(format('select finish_transfer(%L)', :'created'::jsonb ->> 'id'), '192.0.2.1') as done \gset
select ok(:'done'::jsonb ->> 'code' ~ '^[0-9]{4}$', 'nothing to upload: finish_transfer gives the code at once');
select is(:'done'::jsonb - 'code', jsonb_build_object('id', :'created'::jsonb ->> 'id', 'created_at', now(),
  'expires_at', now() + interval '7 days', 'total', 0, 'files', '[]'::jsonb, 'text', repeat('🐬', 9996) || E'\n第二行'),
  'with its text');
select is(tests.anon(format('select finish_transfer(%L)', :'created'::jsonb ->> 'id')), :'done'::jsonb, 'again, the same');
select tests.anon(format('select open_transfer(%L)', :'done'::jsonb ->> 'code'), '192.0.2.2') as opened \gset
select is(:'opened'::jsonb, :'done'::jsonb, 'the code opens the text, files []');

select tests.create('[{"name":"a.txt","size":5}]', ' 见附件 ', '192.0.2.3') as both \gset
insert into storage.objects (bucket_id, name, metadata) values ('transfers', (:'both'::jsonb ->> 'id') || '/1', '{"size":5}');
select tests.anon(format('select finish_transfer(%L)', :'both'::jsonb ->> 'id')) as both_done \gset
select is(:'both_done'::jsonb ->> 'text', '见附件', 'files and a text');
select is(tests.anon(format('select open_transfer(%L)', :'both_done'::jsonb ->> 'code')) ->> 'text', '见附件', 'both received');
select is(jsonb_array_length(tests.anon(format('select open_transfer(%L)', :'both_done'::jsonb ->> 'code')) -> 'files'), 1, 'with the file');

select tests.create('[{"name":"b.txt","size":0}]', null, '192.0.2.4') as plain \gset
insert into storage.objects (bucket_id, name, metadata) values ('transfers', (:'plain'::jsonb ->> 'id') || '/1', '{"size":0}');
select tests.anon(format('select finish_transfer(%L)', :'plain'::jsonb ->> 'id')) as plain_done \gset
select is(:'plain_done'::jsonb -> 'text', 'null', 'files alone: text null');
select is(tests.anon(format('select open_transfer(%L)', :'plain_done'::jsonb ->> 'code')) -> 'text', 'null', 'when received too');

-- Limits ---------------------------------------------------------------------------------------------------------------

select is((select count(*) from generate_series(1, 10) where tests.create('[]', 'hi', '192.0.2.20') ? 'id'), 10::bigint,
  '10 texts within an hour from one IP');
select is(tests.create('[]', 'hi', '192.0.2.20') ->> 'error', 'RATE_LIMITED', 'the 11th: RATE_LIMITED');
select is(tests.anon('select create_transfer(''[{"name":"a","size":1}]'')', '192.0.2.20') ->> 'error', 'RATE_LIMITED',
  'texts and files count together');

insert into transfers (total, code, ready_at, expires_at)
select 5368709120 - (select coalesce(sum(total), 0) from transfers where expires_at > now() or code is null and created_at > now() - interval '2 hours'),
  (select lpad(c::text, 4, '0') from generate_series(0, 9999) c where not exists (select 1 from transfers t where t.code = lpad(c::text, 4, '0')) limit 1),
  now(), now() + interval '1 day' returning id as full \gset
select is(tests.create('[{"name":"a","size":1}]', 'x', '192.0.2.21') ->> 'error', 'STORAGE_FULL', '5 GB taken: a file does not fit');
select ok(tests.create('[]', repeat('x', 10000), '192.0.2.21') ? 'id', 'a text does: it takes no space');
delete from transfers where id = :'full';

-- The bank admin ---------------------------------------------------------------------------------------------------------

select tests.call(:'teacher', 'select list_transfers()') as list \gset
select is((select jsonb_object_agg(t ->> 'id', t -> 'text_chars') from jsonb_array_elements(:'list'::jsonb -> 'transfers') t
    where t ->> 'id' in (:'done'::jsonb ->> 'id', :'both_done'::jsonb ->> 'id', :'plain_done'::jsonb ->> 'id')),
  jsonb_build_object(:'done'::jsonb ->> 'id', 10000, :'both_done'::jsonb ->> 'id', 3, :'plain_done'::jsonb ->> 'id', 0),
  'list_transfers: text_chars, 0 for none');
select ok(:'list' not like '%🐬%' and :'list' not like '%见附件%' and not (:'list'::jsonb -> 'transfers' -> 0 ? 'text'), 'never the text');

select is(tests.call(:'teacher', format('select delete_transfer(%L, ''内容不当'')', :'done'::jsonb ->> 'id')),
  :'done'::jsonb - 'code' - 'text' || '{"text_chars": 10000}', 'deleted early: its length, not its text');
select ok((select before::text from audit_log where action = 'transfer.delete') not like '%🐬%', 'nor logged');
select ok(not exists (select 1 from transfers where id = (:'done'::jsonb ->> 'id')::uuid), 'the text is gone with the transfer');
select is(tests.anon(format('select open_transfer(%L)', :'done'::jsonb ->> 'code')) ->> 'message', 'TRANSFER_NOT_FOUND', 'its code opens nothing');

update transfers set expires_at = now() where id = (:'both_done'::jsonb ->> 'id')::uuid;
select is((app_private.clean_transfers() ->> 'expired')::integer, 1, 'expired: the daily clean-up');
select ok(not exists (select 1 from transfers where id = (:'both_done'::jsonb ->> 'id')::uuid), 'takes the text with it');
select ok(not exists (select 1 from audit_log where after::text like '%见附件%' or before::text like '%见附件%'), 'never in the audit log');

select * from finish();
rollback;
