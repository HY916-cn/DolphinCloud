// node src/lib/audit.test.mjs — 日志: action and table names, the fields of an entry, its object, the groups.
import assert from 'node:assert/strict';
const { actionName, changes, subject, peopleOf, groupOf, ACTIONS, TABLES, GROUPS, knownColumn, allActions } = await import('./audit.ts');

const admin = '0b3a5e6c-1111-4c2a-9a3e-000000000001';
const names = new Map([[admin, '王老师']]);
const entry = (action, before, after, target = null) => ({ id: 1, at: '2026-11-28T20:11:00Z', actor_id: admin, action, target, before, after, ip: null, device_id: null });
const english = /[A-Za-z_]{3,}|[0-9a-f]{8}-[0-9a-f]{4}/;

// The 11月29日 04:11 pause of 信用分: its alert and its own entry.
const alert = entry('risk_alerts.insert', null, {
  id: 7, at: '2026-11-28T20:11:00.512+00:00', kind: 'credit_switch', target: 'settings:credit_enabled', student_no: null, staff_id: admin,
  detail: { reason: null, enabled: false, students: 0 }, status: 'open', handled_at: null, handled_by: null, note: null,
}, 'risk_alerts:7');
assert.equal(actionName(alert.action), '新增风险提醒');
assert.equal(subject(alert, names), '信用分开关');
assert.deepEqual(peopleOf(alert), [admin]);
assert.deepEqual(changes(alert, names), [
  ['时间', '11月29日 04:11'], ['种类', '信用分开关'], ['经办人', '王老师'],
  ['详情 · 原因', '—'], ['详情 · 开启', '否'], ['详情 · 涉及学生', '0 位'], ['状态', '未处理'],
]);
assert.deepEqual(changes(alert, new Map()).find(([k]) => k === '经办人'), ['经办人', '—']);

const pause = entry('credit.switch', { enabled: true }, { enabled: false, reason: null, students: 320 }, 'settings:credit_enabled');
assert.equal(actionName(pause.action), '信用分开关');
assert.equal(subject(pause, names), '暂停');
assert.deepEqual(changes(pause, names), [['开启', '是 → 否'], ['原因', '—'], ['涉及学生', '320 位']]);

// Handling it: only what changed, the handler by name.
const seen = entry('risk_alerts.update', alert.after, { ...alert.after, status: 'seen', handled_by: admin, handled_at: '2026-11-29T01:05:00+00:00' });
assert.deepEqual(changes(seen, names), [['状态', '未处理 → 已查看'], ['处理人', '空 → 王老师'], ['处理时间', '空 → 11月29日 09:05']]);

// The other new actions and a few tables.
assert.equal(actionName('interest.switch'), '活期计息开关');
assert.equal(actionName('loan.terminate'), '终止贷款');
assert.equal(actionName('term.close'), '学期结转');
assert.equal(actionName('savings_interest_switches.insert'), '新增活期计息开关记录');
assert.equal(actionName('loans.update'), '修改贷款');
assert.equal(actionName('something.new'), '其他操作');
assert.equal(actionName('risk_alerts.truncate'), '其他操作');
assert.deepEqual(changes(entry('something.new', null, { a: 1 }), names), []);

const term = entry('term.close', null, { id: 'a8b1c2d3-0000-4000-8000-000000000000', name: '2026 秋季学期', starts_on: '2026-09-01', ends_on: '2027-01-20', closed_at: '2027-01-20T10:00:00+00:00', closed_by: admin });
assert.deepEqual(changes(term, names), [['学期名称', '2026 秋季学期'], ['开始日期', '9月1日'], ['结束日期', '1月20日'], ['结转时间', '1月20日 18:00'], ['结转人', '王老师']]);

const loan = entry('loans.update', { status: 'active', remaining: 80, rate: 2.5, interest_centi: 120 }, { status: 'closed', remaining: 0, rate: 2.5, interest_centi: 250 });
assert.deepEqual(changes(loan, names), [['剩余本金', '80 HTB → 0 HTB'], ['利息', '1.20 HTB → 2.50 HTB'], ['状态', '还款中 → 已结清']]);

// Money with HTB, notes per face, codes by name, uuids and unknown columns left out.
const txn = entry('txn.reverse',
  { id: 'a8b1c2d3-0000-4000-8000-000000000001', txn_no: 'HT1', type: 'deposit', amount: 20, payment: 'cash', denominations: { 10: 2 }, status: 'normal', operator_id: admin, extra: 'x' },
  { id: 'a8b1c2d3-0000-4000-8000-000000000002', txn_no: 'HT2', type: 'reversal', amount: 20, payment: 'cash', denominations: { 10: 2 }, status: 'normal', operator_id: admin, extra: 'y' });
assert.deepEqual(changes(txn, names), [['流水号', 'HT1 → HT2'], ['类型', '存款 → 冲正']]);
const stock = entry('currency_moves.insert', null, { kind: 'issue', batch_no: 'B1', denominations: { 5: 1, 10: 2 }, total: 25 });
assert.deepEqual(changes(stock, names), [['类型', '发行'], ['批次号', 'B1'], ['面额', '10 元 × 2 张、5 元 × 1 张'], ['总额', '25 HTB']]);
assert.deepEqual(changes(entry('loans.update', { status: 'active' }, { status: 'frozen_weird' }), names), []);

// 参数: limits per 学部, a group of values counted.
const limit = entry('settings.update', { key: 'withdraw_single_limit', value: { junior: 200, primary: 200 } }, { key: 'withdraw_single_limit', value: { junior: 200, primary: 150 } });
assert.equal(subject(limit, names), '单笔取款上限');
assert.deepEqual(changes(limit, names), [['取值', '小学部 200 HTB、初中部 200 HTB → 小学部 150 HTB、初中部 200 HTB']]);
const rates = entry('settings.update', { key: 'term_rates', value: { 2: 2.5, 4: 2.75 } }, { key: 'term_rates', value: { 2: 2.6, 4: 2.8 } });
assert.deepEqual(changes(rates, names), [['取值', '改了 2 项']]);
const anon = entry('settings.update', { key: 'ranking_anonymous', value: true }, { key: 'ranking_anonymous', value: false });
assert.deepEqual(changes(anon, names), [['取值', '是 → 否']]);
assert.equal(subject(entry('settings.update', { key: 'no_such_key' }, {}), names), '');

// Nothing in the titles or the fields of these entries is English or a uuid.
for (const e of [alert, pause, seen, term, loan, txn, stock, limit, rates]) {
  assert.ok(!english.test(actionName(e.action) + subject(e, names)), e.action);
  for (const [k, v] of changes(e, names)) assert.ok(!english.test(k + v.replace(/HTB|HT\d|B1/g, '')), `${e.action} ${k} ${v}`);
}

// Every action and table is in one of the 13 groups; every table has its columns.
assert.equal(Object.keys(GROUPS).length, 13);
for (const a of Object.keys(ACTIONS)) assert.ok(groupOf(a), a);
for (const t of Object.keys(TABLES)) assert.ok(groupOf(`${t}.insert`), t);
assert.equal(groupOf('term_deposits.update'), 'invest');
assert.equal(groupOf('term.close'), 'term');
assert.ok(knownColumn('risk_alerts', 'target') && knownColumn('risk_alerts', 'detail') && !knownColumn('risk_alerts', 'nope'));
assert.equal(allActions().length, Object.keys(ACTIONS).length + 3 * Object.keys(TABLES).length);
assert.equal(subject(entry('user_roles.insert', null, { user_id: admin, role: 'teacher' }, `user_roles:${admin}`), names), '王老师 · 银行管理员');
console.log('audit ok');
