-- 以前的下班总结 (PHASE-1.md §7.5, PHASE-2.md §4, §16.2): the summary of any duty, read again later from 考勤 — the
-- teller their own, the accountant, president and bank admin everyone's — and the list of duties to choose from, each
-- with the shifts it matches in 考勤.

-- The duty p_duty_id, or the caller's open duty when null, if the caller may read its summary.
create function app_private.summary_duty(p_duty_id uuid, p_me uuid) returns public.duty
language plpgsql stable security definer set search_path = '' as $$
declare
  v_duty public.duty;
begin
  if p_duty_id is null then
    select * into v_duty from public.duty where user_id = p_me and ended_at is null;
    if not found then
      perform app_private.fail('OFF_DUTY');
    end if;
  else
    select * into v_duty from public.duty where id = p_duty_id;
    if not found then
      perform app_private.fail('INVALID_INPUT', '{"field":"duty_id"}');
    end if;
    if v_duty.user_id <> p_me and not (app_private.has_role('accountant') or app_private.has_role('teacher')) then
      perform app_private.fail('FORBIDDEN', '{"roles":["accountant","president","teacher"]}', '42501');
    end if;
  end if;
  return v_duty;
end
$$;

-- duty_txns as in 20261106000000_audit_fixes.sql, of the caller's open duty or of p_duty_id: the teller's transactions
-- from 上班 to 下班, the ones on the summary end_duty counted.
drop function public.duty_txns();
create function public.duty_txns(p_duty_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_duty public.duty := app_private.summary_duty(p_duty_id, app_private.require_role('teller', 'accountant', 'teacher'));
begin
  return coalesce((select jsonb_agg(jsonb_build_object('txn_no', t.txn_no, 'type', t.type, 'amount', t.amount,
      'balance_delta', t.balance_delta, 'payment', t.payment, 'status', t.status, 'created_at', t.created_at,
      'student_no', t.student_no, 'name', s.name) order by t.seq)
    from public.txns t left join public.students s on s.student_no = t.student_no
    where t.operator_id = v_duty.user_id and t.created_at >= v_duty.started_at
      and (v_duty.ended_at is null or t.created_at <= v_duty.ended_at)), '[]');
end
$$;
revoke execute on function public.duty_txns(uuid) from public, anon;
grant execute on function public.duty_txns(uuid) to authenticated;

-- 下班总结 list for 考勤: duties newest first, the teller's own (p_user_id is then theirs or null), everyone's or
-- p_user_id's for the accountant, president and bank admin, begun from p_from to p_to (Shanghai dates); p_before is the
-- id of the last duty of the page before. Each: {"id","user_id","name","started_at","ended_at","txns","status",
-- "float_adds","shifts":[{"day","shift"}]}, txns counted so far for an open duty, shifts those of 上班 and 下班.
create function public.duty_history(p_user_id uuid default null, p_from date default null, p_to date default null,
  p_before uuid default null, p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teller', 'accountant', 'teacher');
  v_all boolean := app_private.has_role('accountant') or app_private.has_role('teacher');
  v_user uuid := p_user_id;
  v_at timestamptz;
begin
  if not v_all then
    if p_user_id is distinct from null and p_user_id <> v_me then
      perform app_private.fail('FORBIDDEN', '{"roles":["accountant","president","teacher"]}', '42501');
    end if;
    v_user := v_me;
  end if;
  if p_limit is null or p_limit not between 1 and 50 then
    perform app_private.fail('INVALID_INPUT', '{"field":"limit"}');
  end if;
  if p_before is not null then
    select started_at into v_at from public.duty where id = p_before and (v_user is null or user_id = v_user);
    if not found then
      perform app_private.fail('INVALID_INPUT', '{"field":"before"}');
    end if;
  end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.started_at desc, r.id desc) from (
    select d.id, d.user_id, p.display_name as name, d.started_at, d.ended_at,
      coalesce(d.txns, (select count(*) from public.txns t where t.operator_id = d.user_id and t.created_at >= d.started_at))::integer as txns,
      coalesce(c.status, case when d.ended_at is null then 'open' end) as status,
      (select count(*) from public.float_adds f where f.duty_id = d.id)::integer as float_adds,
      (select jsonb_agg(distinct jsonb_build_object('day', app_private.cn_date(a), 'shift', app_private.shift_of(a)))
       from unnest(array[d.started_at, d.ended_at]) a where a is not null) as shifts
    from public.duty d join public.profiles p on p.id = d.user_id left join public.cash_counts c on c.duty_id = d.id
    where (v_user is null or d.user_id = v_user)
      and (p_from is null or d.started_at >= p_from::timestamp at time zone 'Asia/Shanghai')
      and (p_to is null or d.started_at < (p_to + 1)::timestamp at time zone 'Asia/Shanghai')
      and (p_before is null or (d.started_at, d.id) < (v_at, p_before))
    order by d.started_at desc, d.id desc limit p_limit) r), '[]');
end
$$;
revoke execute on function public.duty_history(uuid, date, date, uuid, integer) from public, anon;
grant execute on function public.duty_history(uuid, date, date, uuid, integer) to authenticated;
