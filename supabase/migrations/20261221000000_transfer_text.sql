-- 文件传输 with a text (PHASE-2.md §16.4): a send carries files, a text of up to 10,000 characters, or both. The text
-- lives in its transfer's row, so it goes with it at expiry, the daily clean-up and an early deletion; like the rest of
-- public.transfer*, it is never in a backup. The receiver sees it; the bank admin sees its length alone.

alter table public.transfers add column text text check (length(text) between 1 and 10000); -- 文字，前后的空白已去掉

-- transfer_json as in 20261208000000_public_pages.sql: files is [] for a text alone. Never the text, which finish_transfer
-- and open_transfer add for the sender and receiver.
create or replace function app_private.transfer_json(p public.transfers) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'created_at', p.ready_at, 'expires_at', p.expires_at, 'total', p.total,
    'files', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'name', f.name, 'size', f.size) order by f.seq)
              from public.transfer_files f where f.transfer_id = p.id), '[]'))
$$;

-- create_transfer as in 20261208000100_transfer_details.sql, with p_text: trimmed of white space at both ends, an empty
-- text is none; over 10,000 characters is INVALID_INPUT {"field":"text","max":10000}. p_files may be [] when there is a
-- text (nothing to upload: finish_transfer gives the code at once); neither is INVALID_INPUT {"field":"files"}. A text
-- counts towards the 10 sends an hour, not towards 200 MB or 5 GB. One function with a default, not two of one name,
-- so PostgREST has a single create_transfer to call.
drop function public.create_transfer(jsonb);
create function public.create_transfer(p_files jsonb, p_text text default null) returns jsonb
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
  if v_total + (select coalesce(sum(total), 0) from public.transfers
                where expires_at > now() or code is null and created_at > now() - interval '2 hours') > 5368709120 then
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
revoke execute on function public.create_transfer(jsonb, text) from public, anon;
grant execute on function public.create_transfer(jsonb, text) to anon, authenticated;

-- finish_transfer as in 20261208000000_public_pages.sql, with "text" (null when none).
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

-- open_transfer as in 20261208000000_public_pages.sql, with "text" (null when none) and files [] for a text alone.
create or replace function public.open_transfer(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ip text := app_private.client_ip();
  v_misses timestamptz[] := array(select at from public.transfer_misses where ip is not distinct from v_ip
    and at > now() - interval '20 minutes' order by at desc limit 10);
  v_transfer public.transfers;
begin
  if cardinality(v_misses) = 10 and v_misses[1] - v_misses[10] <= interval '10 minutes'
     and now() < v_misses[1] + interval '10 minutes' then
    perform app_private.fail('RATE_LIMITED', jsonb_build_object('retry_at', v_misses[1] + interval '10 minutes'));
  end if;
  select * into v_transfer from public.transfers where code = p_code and expires_at > now();
  if v_transfer.id is null then
    insert into public.transfer_misses (ip) values (v_ip);
    perform set_config('response.status', '400', true);
    return jsonb_build_object('code', 'P0001', 'message', 'TRANSFER_NOT_FOUND', 'details', '{}', 'hint', null);
  end if;
  return app_private.transfer_json(v_transfer) || jsonb_build_object('code', v_transfer.code, 'text', v_transfer.text,
    'files', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'name', f.name, 'size', f.size,
        'url', format('/storage/v1/object/sign/transfers/%s/%s?token=%s&download=%s', f.transfer_id, f.seq,
          app_private.storage_token(jsonb_build_object('url', format('transfers/%s/%s', f.transfer_id, f.seq),
            'scope', 'download', 'exp', extract(epoch from v_transfer.expires_at)::bigint)),
          app_private.url_encode(f.name))) order by f.seq)
      from public.transfer_files f where f.transfer_id = v_transfer.id), '[]'));
end
$$;

-- list_transfers as in 20261208000100_transfer_details.sql, each transfer with "text_chars" (0 when none), not the text.
create or replace function public.list_transfers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teacher');
begin
  perform app_private.forbid_president();
  return (select jsonb_build_object('count', count(*), 'total', coalesce(sum(t.total), 0), 'limit', 5368709120,
      'transfers', coalesce(jsonb_agg(app_private.transfer_json(t)
        || jsonb_build_object('text_chars', coalesce(length(t.text), 0), 'ip', t.ip) order by t.ready_at desc), '[]'))
    from public.transfers t where t.expires_at > now());
end
$$;

-- delete_transfer as in 20261208000000_public_pages.sql: returns and logs the transfer with "text_chars", never the text.
create or replace function public.delete_transfer(p_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teacher');
  v_transfer public.transfers;
  v_json jsonb;
begin
  perform app_private.forbid_president();
  if coalesce(length(trim(p_reason)), 0) not between 1 and 200 then
    perform app_private.fail('INVALID_INPUT', '{"field":"reason"}');
  end if;
  select * into v_transfer from public.transfers where id = p_id and expires_at > now() for update;
  if v_transfer.id is null then
    perform app_private.fail('TRANSFER_NOT_FOUND');
  end if;
  v_json := app_private.transfer_json(v_transfer) || jsonb_build_object('text_chars', coalesce(length(v_transfer.text), 0));
  perform app_private.drop_transfers(array[p_id]);
  perform app_private.log('transfer.delete', 'transfers:' || p_id, v_json, jsonb_build_object('reason', trim(p_reason)));
  return v_json;
end
$$;
