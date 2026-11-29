-- 补拿备用金 (PHASE-2.md §4, §7.1): a teller on duty who fetches more notes for the cash box records them; they add to
-- this duty's 备用金, so the 应有 and 轧账 count them, and each fetch stays on its own row for the cash table and the
-- printed summary. No risk alert: the notes are counted at 下班 and at 复核 like the rest of the 备用金.

create table public.float_adds (
  id          uuid primary key,                -- 客户端生成，作幂等键
  duty_id     uuid not null references public.duty(id),
  notes       jsonb not null,                  -- 各面额张数，只列张数为正的面额
  total       integer not null check (total > 0),
  operator_id uuid not null references public.profiles(id),
  created_at  timestamptz not null default now()
);
create index on public.float_adds (duty_id, created_at);
create trigger audit after insert or update or delete on public.float_adds for each row execute function app_private.audit_row();
create trigger append_only before update or delete on public.float_adds for each row execute function app_private.append_only();
alter table public.float_adds enable row level security;
grant select on public.float_adds to authenticated;
create policy read on public.float_adds for select to authenticated using (
  exists (select 1 from public.duty d where d.id = duty_id and d.user_id = auth.uid())
  or (select app_private.has_role('accountant')) or (select app_private.has_role('teacher')));

-- A duty's fetches, by time: [{"id","created_at","notes","total","operator_id","operator_name"}].
create function app_private.float_adds_json(p_duty_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'created_at', f.created_at, 'notes', f.notes, 'total', f.total,
      'operator_id', f.operator_id, 'operator_name', p.display_name) order by f.created_at, f.id), '[]')
  from public.float_adds f join public.profiles p on p.id = f.operator_id where f.duty_id = p_duty_id
$$;

-- duty_cash as in 20261112000000_cash_counts.sql, with float_adds: the 备用金 fetched during the duty, already in float.
create or replace function public.duty_cash(p_duty_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller', 'accountant', 'teacher');
  v_duty public.duty;
begin
  if p_duty_id is null then
    select * into v_duty from public.duty where user_id = v_me and ended_at is null;
    if not found then
      perform app_private.fail('OFF_DUTY');
    end if;
  else
    select * into v_duty from public.duty where id = p_duty_id;
    if not found then
      perform app_private.fail('INVALID_INPUT', '{"field":"duty_id"}');
    end if;
    if v_duty.user_id <> v_me and not (app_private.has_role('accountant') or app_private.has_role('teacher')) then
      perform app_private.fail('FORBIDDEN', '{"roles":["accountant","president","teacher"]}', '42501');
    end if;
  end if;
  return jsonb_build_object('duty_id', v_duty.id, 'user_id', v_duty.user_id, 'started_at', v_duty.started_at,
      'ended_at', v_duty.ended_at,
      'status', coalesce((select status from public.cash_counts where duty_id = v_duty.id), case when v_duty.ended_at is null then 'open' end),
      'float_adds', app_private.float_adds_json(v_duty.id))
    || app_private.duty_cash(v_duty);
end
$$;

-- 补拿备用金: p_float is the notes fetched ({"denomination": count}, as for 上班, at least one note), added to the
-- caller's open duty begun today. p_id is the fetch's id: sent again, it returns the same result. Returns duty_cash of
-- that duty with float_add, the fetch.
create function public.add_float(p_id uuid, p_float jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller');
  v_duty public.duty;
  v_add public.float_adds;
  v_notes jsonb;
begin
  if p_id is null then
    perform app_private.fail('INVALID_INPUT', '{"field":"id"}');
  end if;
  select * into v_duty from public.duty where user_id = v_me and ended_at is null for update;
  select * into v_add from public.float_adds where id = p_id;
  if found then
    if v_add.operator_id <> v_me then
      perform app_private.fail('INVALID_INPUT', '{"field":"id"}');
    end if;
  else
    if v_duty.id is null then
      perform app_private.fail('OFF_DUTY');
    end if;
    if app_private.cn_date(v_duty.started_at) < app_private.cn_date(now()) then
      perform app_private.fail('STALE_DUTY', jsonb_build_object('started_at', v_duty.started_at));
    end if;
    perform app_private.cash_total(p_float);
    v_notes := (select coalesce(jsonb_object_agg(key, value::integer order by key::integer), '{}') from jsonb_each_text(p_float) where value::integer > 0);
    if v_notes = '{}' then
      perform app_private.fail('INVALID_AMOUNT');
    end if;
    insert into public.float_adds (id, duty_id, notes, total, operator_id)
    values (p_id, v_duty.id, v_notes, app_private.cash_sum(v_notes), v_me) returning * into v_add;
    insert into public.cash_counts (duty_id, float) values (v_duty.id, app_private.cash_notes(v_notes))
    on conflict (duty_id) do update set float = (select jsonb_object_agg(k, coalesce((public.cash_counts.float ->> k)::integer, 0)
        + coalesce((v_notes ->> k)::integer, 0))
      from (select jsonb_object_keys(public.cash_counts.float) union select jsonb_object_keys(excluded.float)) x(k));
  end if;
  return public.duty_cash(v_add.duty_id) || jsonb_build_object('float_add',
    (select e from jsonb_array_elements(app_private.float_adds_json(v_add.duty_id)) e where e ->> 'id' = v_add.id::text));
end
$$;
revoke execute on function public.add_float(uuid, jsonb) from public, anon;
grant execute on function public.add_float(uuid, jsonb) to authenticated;
