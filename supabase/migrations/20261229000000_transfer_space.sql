-- 文件传输's 5 GB (PHASE-2.md §16.4) counts bytes that are there, not bytes a sender says are coming: the transfers with
-- a code that have not expired, and the files already uploaded to sends still within their 2 hours. Declaring a send
-- reserves nothing, so sends that never upload cannot fill the space for everyone. finish_transfer checks again before
-- it gives a code: the transfers with a code and this one must fit in 5 GB.

-- Bytes taken towards the 5 GB: totals of transfers with a code not expired, and the uploaded files of sends without a
-- code created within the last 2 hours (Storage's size of each object, whatever was declared).
create function app_private.transfer_space() returns bigint
language sql stable security definer set search_path = '' as $$
  select (select coalesce(sum(total), 0) from public.transfers where expires_at > now())
    + (select coalesce(sum((o.metadata ->> 'size')::bigint), 0)
       from public.transfers t
       join public.transfer_files f on f.transfer_id = t.id
       join storage.objects o on o.bucket_id = 'transfers' and o.name = f.transfer_id || '/' || f.seq
       where t.code is null and t.created_at > now() - interval '2 hours')
$$;
revoke execute on function app_private.transfer_space() from public, anon, authenticated;

-- create_transfer as in 20261221000000_transfer_text.sql, with STORAGE_FULL when this send and app_private.transfer_space()
-- would pass 5 GB.
create or replace function public.create_transfer(p_files jsonb, p_text text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ip text := app_private.client_ip();
  v_text text := nullif(regexp_replace(p_text, '^[\s 　﻿]+|[\s 　﻿]+$', '', 'g'), '');
  v_total bigint;
  v_recent timestamptz[];
  v_transfer public.transfers;
begin
  if jsonb_typeof(p_files) is distinct from 'array'
     or exists (select 1 from jsonb_array_elements(p_files) f
                where jsonb_typeof(f -> 'name') is distinct from 'string' or length(f ->> 'name') not between 1 and 255
                   or not app_private.json_int_between(f -> 'size', 0, 9007199254740991)) then
    perform app_private.fail('INVALID_INPUT', '{"field":"files"}');
  end if;
  if length(v_text) > 10000 then
    perform app_private.fail('INVALID_INPUT', '{"field":"text","max":10000}');
  end if;
  if jsonb_array_length(p_files) = 0 and v_text is null then
    perform app_private.fail('INVALID_INPUT', '{"field":"files"}');
  end if;
  if jsonb_array_length(p_files) > 20 then
    perform app_private.fail('FILE_TOO_LARGE', jsonb_build_object('field', 'count', 'max', 20, 'count', jsonb_array_length(p_files)));
  end if;
  if exists (select 1 from jsonb_array_elements(p_files) f where (f ->> 'size')::bigint > 104857600) then
    perform app_private.fail('FILE_TOO_LARGE', jsonb_build_object('field', 'file', 'max', 104857600,
      'files', (select jsonb_agg(jsonb_build_object('name', f ->> 'name', 'size', (f ->> 'size')::bigint) order by i)
                from jsonb_array_elements(p_files) with ordinality x(f, i) where (f ->> 'size')::bigint > 104857600)));
  end if;
  v_total := (select coalesce(sum((f ->> 'size')::bigint), 0) from jsonb_array_elements(p_files) f);
  if v_total > 209715200 then
    perform app_private.fail('FILE_TOO_LARGE', jsonb_build_object('field', 'total', 'max', 209715200, 'total', v_total));
  end if;
  v_recent := array(select created_at from public.transfers where ip is not distinct from v_ip
    and created_at > now() - interval '1 hour' order by created_at desc limit 10);
  if cardinality(v_recent) >= 10 then
    perform app_private.fail('RATE_LIMITED', jsonb_build_object('retry_at', v_recent[10] + interval '1 hour'));
  end if;
  -- One sender at a time checks the space and, in finish_transfer, takes a code.
  perform pg_advisory_xact_lock(hashtext('public.transfers'));
  if v_total + app_private.transfer_space() > 5368709120 then
    perform app_private.fail('STORAGE_FULL');
  end if;
  insert into public.transfers (ip, total, text) values (v_ip, v_total, v_text) returning * into v_transfer;
  insert into public.transfer_files (transfer_id, seq, name, size)
  select v_transfer.id, i, f ->> 'name', (f ->> 'size')::bigint from jsonb_array_elements(p_files) with ordinality x(f, i);
  return jsonb_build_object('id', v_transfer.id, 'upload_until', v_transfer.created_at + interval '2 hours',
    'files', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'name', f.name, 'size', f.size,
        'url', format('/storage/v1/object/upload/sign/transfers/%s/%s?token=%s', f.transfer_id, f.seq,
          app_private.storage_token(jsonb_build_object('url', format('transfers/%s/%s', f.transfer_id, f.seq),
            'scope', 'upload', 'upsert', true,
            'exp', extract(epoch from v_transfer.created_at + interval '2 hours')::bigint)))) order by f.seq)
      from public.transfer_files f where f.transfer_id = v_transfer.id), '[]'));
end
$$;

-- finish_transfer as in 20261221000000_transfer_text.sql, with STORAGE_FULL also when the transfers with a code that
-- have not expired and this one would pass 5 GB (its files stay until the send's 2 hours are over).
create or replace function public.finish_transfer(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_transfer public.transfers;
  v_missing jsonb;
  v_code text;
begin
  select * into v_transfer from public.transfers where id = p_id for update;
  if v_transfer.code is not null and v_transfer.expires_at > now() then
    return app_private.transfer_json(v_transfer) || jsonb_build_object('code', v_transfer.code, 'text', v_transfer.text);
  end if;
  if v_transfer.id is null or v_transfer.code is not null or v_transfer.created_at <= now() - interval '2 hours' then
    perform app_private.fail('TRANSFER_NOT_FOUND');
  end if;
  v_missing := (select jsonb_agg(f.seq order by f.seq) from public.transfer_files f
    where f.transfer_id = p_id and not exists (select 1 from storage.objects o where o.bucket_id = 'transfers'
                      and o.name = f.transfer_id || '/' || f.seq and (o.metadata ->> 'size')::bigint = f.size));
  if v_missing is not null then
    perform app_private.fail('TRANSFER_INCOMPLETE', jsonb_build_object('missing', v_missing));
  end if;
  perform pg_advisory_xact_lock(hashtext('public.transfers'));
  if v_transfer.total + (select coalesce(sum(total), 0) from public.transfers where expires_at > now()) > 5368709120 then
    perform app_private.fail('STORAGE_FULL');
  end if;
  v_code := (select lpad(c::text, 4, '0') from generate_series(0, 9999) c
             where not exists (select 1 from public.transfers t where t.code = lpad(c::text, 4, '0'))
             order by random() limit 1);
  if v_code is null then
    perform app_private.fail('STORAGE_FULL');
  end if;
  update public.transfers set code = v_code, ready_at = now(), expires_at = now() + interval '7 days'
  where id = p_id returning * into v_transfer;
  return app_private.transfer_json(v_transfer) || jsonb_build_object('code', v_transfer.code, 'text', v_transfer.text);
end
$$;
