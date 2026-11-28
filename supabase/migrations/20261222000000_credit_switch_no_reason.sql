-- 信用分开关 (PHASE-2.md §8.5) takes no reason, like 活期计息: turning it off asks only for a second look. p_reason
-- stays for callers that still send one; empty, the log and the 风险提醒 record it as null.

-- set_credit_enabled as in 20261121000000_credit_switch.sql, without the reason required to turn it off.
create or replace function public.set_credit_enabled(p_on boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teacher');
  v_reason text := nullif(trim(p_reason), '');
  v_setting public.settings;
  v_at timestamptz := clock_timestamp();  -- each turn its own ref, even two in one transaction
  v_ref text;
  v_n integer := 0;
  r record;
begin
  perform app_private.forbid_president();
  if p_on is null then
    perform app_private.fail('INVALID_INPUT', '{"field":"on"}');
  end if;
  select * into v_setting from public.settings where key = 'credit_enabled' for update;
  if v_setting.value = to_jsonb(p_on) then
    return jsonb_build_object('enabled', p_on, 'changed', false, 'students', 0);
  end if;
  if p_on then
    v_ref := 'credit_switch:' || extract(epoch from v_setting.updated_at);
    for r in
      select e.student_no, e.score - e.delta - c.score as delta from public.credit_events e join public.credit_scores c using (student_no)
      where e.rule = 'switch_off' and e.ref = v_ref order by e.student_no
    loop
      v_n := v_n + (app_private.credit_change(r.student_no, r.delta, 'switch_on', '信用分重新开启，恢复暂停前的分数', v_ref, v_me) is not null)::integer;
    end loop;
  else
    v_ref := 'credit_switch:' || extract(epoch from v_at);
    for r in select student_no, score from public.credit_scores where score <> 600 order by student_no loop
      v_n := v_n + (app_private.credit_change(r.student_no, 600 - r.score, 'switch_off', '信用分暂停，按 600 分计', v_ref, v_me) is not null)::integer;
    end loop;
  end if;
  update public.settings set value = to_jsonb(p_on), updated_by = v_me, updated_at = v_at where key = 'credit_enabled';
  perform app_private.log('credit.switch', 'settings:credit_enabled', jsonb_build_object('enabled', not p_on),
    jsonb_build_object('enabled', p_on, 'reason', v_reason, 'students', v_n));
  return jsonb_build_object('enabled', p_on, 'changed', true, 'students', v_n);
end
$$;
revoke execute on function public.set_credit_enabled(boolean, text) from public, anon;
grant execute on function public.set_credit_enabled(boolean, text) to authenticated;
