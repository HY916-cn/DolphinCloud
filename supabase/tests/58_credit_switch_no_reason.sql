-- 信用分开关 without a reason (PHASE-2.md §8.5): turned off and on again with none, or a blank one, like 活期计息; the
-- log, the switch's own events and the 风险提醒 are written as with one, the reason null, and the alert is 已查看 as usual.
\ir helpers/setup.psql

select tests.staff('teacher', 'teacher') as teacher \gset
select tests.student('n1', 0) \gset
select tests.student('n2', 0) \gset
select app_private.credit_change('n1', 80, 'manual', '测试');

-- Off with no reason: the scores at 600 by the usual event.
select is(tests.call(:'teacher', 'select set_credit_enabled(false, null)') - 'students', '{"enabled": false, "changed": true}', 'off with no reason');
select is(app_private.setting('credit_enabled'), 'false', 'and off');
select is((select row(score, delta, reason)::text from credit_events where student_no = 'n1' and rule = 'switch_off'),
  row(600, -80, '信用分暂停，按 600 分计')::text, 'n1 at 600, with the usual words');
select is((select updated_by from settings where key = 'credit_enabled'), :'teacher'::uuid, 'by the bank admin');
select is((select row(actor_id, before, after - 'students', after -> 'reason')::text from audit_log where action = 'credit.switch'),
  row(:'teacher'::uuid, '{"enabled": true}'::jsonb, '{"reason": null, "enabled": false}'::jsonb, 'null'::jsonb)::text,
  'logged, the reason null');
select (select id from risk_alerts where kind = 'credit_switch') as sw \gset
select is((select row(target, staff_id, status, detail - 'students', detail ? 'students')::text from risk_alerts where id = :sw),
  row('settings:credit_enabled', :'teacher'::uuid, 'open', '{"reason": null, "enabled": false}'::jsonb, true)::text,
  'a credit_switch alert, the reason null');
select is(tests.call(:'teacher', format('select handle_alert(%s, %L, null)', :sw, 'seen')) #>> '{alert,status}', 'seen', 'marked 已查看');

-- On with a blank reason: each score back, the reason null again.
select is(tests.call(:'teacher', 'select set_credit_enabled(true, ''  '')') - 'students', '{"enabled": true, "changed": true}', 'on with a blank reason');
select is((select score from credit_scores where student_no = 'n1'), 680, 'n1 back at 680');
select is((select count(*)::int from audit_log where action = 'credit.switch' and after -> 'reason' = 'null'), 2, 'both logged with a null reason');
select is((select count(*)::int from risk_alerts where kind = 'credit_switch' and detail -> 'reason' = 'null'), 2, 'and both alerted');

select * from finish();
rollback;
