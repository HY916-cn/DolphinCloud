// 日志 (design system data.md 日志（后台）): every action's name, every audited table's and column's name, and how each
// value reads, so the log shows no code, table, column, key, English value or uuid. Function logs are
// app_private.log('<action>') and app_private.log_system (backup, 理财取数, file transfer cleanup, jobs) and the sign-in
// hook (login.*); trigger rows are "<table>.<insert|update|delete>" (app_private.audit_row). e2e/audit-names.spec.ts
// checks every action and every audited column in the database against these tables. lib/format's, lib/cash's and
// lib/alerts' writing is copied so this file loads on its own, as the unit tests load it.

export type Entry = {
  id: number; at: string; actor_id: string | null; action: string; target: string | null;
  before: unknown; after: unknown; ip: string | null; device_id: string | null;
};
type Row = Record<string, unknown>;
// Display names of the people an entry's uuids point to.
export type Names = Map<string, string>;
// How a value reads; null leaves the line out (an untranslated code, another object's uuid).
type Show = (v: unknown, row: Row, names: Names) => string | null;
// A column or key: its name, with how its value reads or (a jsonb column) the names of its keys; null is never shown.
type Field = string | [string, Show] | [string, Fields] | null;
type Fields = Record<string, Field>;

const asRow = (v: unknown): Row => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : {});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---- Values ----
const SHANGHAI = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
// 11月29日 04:11 (Asia/Shanghai); 11月29日 for a date.
export function clock(iso: string) {
  const t = Object.fromEntries(SHANGHAI.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${t.month}月${t.day}日 ${t.hour}:${t.minute}`;
}
export const monthDay = (day: string) => `${Number(day.slice(5, 7))}月${Number(day.slice(8, 10))}日`;
const htb = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('en-US')} HTB`;
const centi = (c: number) => `${c < 0 ? '−' : ''}${Math.abs(Math.trunc(c / 100)).toLocaleString('en-US')}.${String(Math.abs(c) % 100).padStart(2, '0')} HTB`;

// Any value as it reads: 是/否, 空, times and dates, a list; a uuid or an object's insides are not shown.
export function show(v: unknown): string | null {
  if (v == null || v === '') return '空';
  if (typeof v === 'boolean') return v ? '是' : '否';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') {
    if (UUID.test(v)) return null;
    if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return clock(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return monthDay(v);
    return v;
  }
  if (Array.isArray(v)) {
    if (v.some((x) => x && typeof x === 'object')) return `${v.length} 项`;
    const parts = v.map(show);
    return parts.includes(null) ? null : parts.join('、');
  }
  return `${Object.keys(v as object).length} 项`;
}
const num = (f: (n: number) => string): Show => (v) => (typeof v === 'number' ? f(v) : show(v));
const amount = num(htb);
const amountCenti = num(centi);
const unit = (u: string): Show => num((n) => `${n} ${u}`);
const rate = num((n) => `${Number(n.toFixed(4))}%`);
const times = num((n) => `×${n}`);
const signed = (u: string): Show => num((n) => `${n < 0 ? '−' : '+'}${Math.abs(n)} ${u}`);
const count = (u: string): Show => (v) => (Array.isArray(v) ? `${v.length} ${u}` : typeof v === 'number' ? `${v} ${u}` : show(v));
// The person a uuid points to, by name; — when they cannot be found.
const person: Show = (v, _row, names) => (v == null ? '空' : names.get(String(v)) ?? '—');
// A reason that may be left out (暂停信用分 records none): — when there is none, listed even on a new row.
const reason: Show = (v) => (v == null || v === '' ? '—' : show(v));
// A code by its name; one without a name is left out.
const words = (map: Record<string, string>): Show => (v) => (v == null ? '空' : map[String(v)] ?? null);
// Notes counted per face ({"10": 2}): 10 元 × 2 张、5 元 × 1 张.
const cash: Show = (v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return show(v);
  const parts = Object.entries(v as Record<string, number>).filter(([, n]) => n).sort(([a], [b]) => Number(b) - Number(a))
    .map(([face, n]) => `${face} 元 × ${n} 张`);
  return parts.length ? parts.join('、') : '空';
};
// 轧账 differences per face (counted − expected): 5 元少 1 张、2 元多 1 张.
const diff: Show = (v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return show(v);
  const parts = Object.entries(v as Record<string, number>).filter(([, n]) => n).sort(([a], [b]) => Number(b) - Number(a))
    .map(([face, n]) => `${face} 元${n > 0 ? '多' : '少'} ${Math.abs(n)} 张`);
  return parts.length ? parts.join('、') : '面额不对';
};

// ---- Codes ----
export const ROLES: Record<string, string> = {
  teller: '柜员', accountant: '财务', storekeeper: '库管', president: '行长', teacher: '银行管理员', sysadmin: '运维员',
};
const SHIFTS = { am: '中午班', pm: '下午班' };
const DIVISIONS = { primary: '小学部', junior: '初中部' };
const TXN_TYPES = {
  opening: '期初余额', deposit: '存款', withdraw: '取款', purchase: '兑换', reversal: '冲正', salary: '工资', interest: '利息',
  term_open: '开定期', term_close: '定期转回', wealth_buy: '买理财', wealth_close: '理财转回', loan: '贷款', repay: '还款',
  closing: '注销清零', adjust: '调账',
};
const PAYMENTS = { account: '账户', cash: '现金' };
const PRODUCTS: Record<string, string> = { bond: '国债', gold: '黄金', csi300: '沪深 300', chinext: '创业板指', hsi: '恒生指数', ndx: '纳斯达克 100' };
// 风险提醒 kinds (design system RiskAlerts 种类) and statuses.
export const ALERT_KINDS: Record<string, string> = {
  loan_large: '大额贷款', loan_overdue: '贷款逾期', withdraw_large: '大额取款', term_early: '提前支取', reversal_many: '冲正过多',
  ops_frequent: '频繁操作', setting_change: '参数修改', credit_adjust: '信用分调整', stock_low: '库存不足', cash_unbalanced: '轧账不平',
  manual_entry: '补录流水', txn_correct: '编辑流水', credit_switch: '信用分开关',
};
const ALERT_STATUS = { open: '未处理', seen: '已查看', terminated: '已终止' };
const CREDIT_RULES = {
  manual: '手动调整', switch_off: '暂停信用分', switch_on: '重新开启信用分',
  repay_on_time: '按时还清一期', repay_early: '提前还清一笔贷款', overdue: '逾期', overdue_week: '逾期后每满一周', deposit_week: '上周有存款',
  deposit_streak: '连续 4 周都有存款', withdraw_half: '上周取款超过余额的一半', account_age: '开户每满 4 周',
  balance_100: '上周日均余额 100 HTB 以上', balance_300: '上周日均余额 300 HTB 以上',
};
// Parameters by the names the 参数 page gives them.
export const SETTINGS: Record<string, string> = {
  denominations: '面额', withdraw_single_limit: '单笔取款上限', withdraw_daily_limit: '单日取款上限',
  ranking_anonymous: '排名匿名', ranking_size: '排名人数', promotion_date: '升年级日期', salary_per_shift: '班次工资',
  credit_curve: '信用分计算参数', credit_rules: '加减分规则', credit_enabled: '信用分开关',
  anchor_params: '锚点参数', term_rates: '定期周利率', term_multipliers: '定期倍数', loan_multiplier: '贷款倍数', penalty_multiplier: '罚息倍数',
  wealth_params: '理财参数', payout_ratio_min: '兑付能力提示线', risk_rules: '风险提醒', salary_rates: '工资标准', savings_interest_enabled: '活期计息',
};
// A parameter's value: 取款限额 per 学部, a list, a single value; a group of values by how many it holds.
const settingValue = (key: unknown, v: unknown) => {
  if ((key === 'withdraw_single_limit' || key === 'withdraw_daily_limit') && v && typeof v === 'object' && !Array.isArray(v))
    return Object.entries(DIVISIONS).filter(([k]) => k in v).map(([k, name]) => `${name} ${htb(Number((v as Row)[k]))}`).join('、');
  if (key === 'promotion_date' && typeof v === 'string' && /^\d{2}-\d{2}$/.test(v)) return monthDay(`0000-${v}`);
  return show(v);
};
const setting: Show = (v, row) => settingValue(row.key, v);

// ---- Tables (trigger rows) and their columns ----
export const TABLES: Record<string, string> = {
  students: '学生', profiles: '账号', user_roles: '身份', products: '商品', currency_issues: '发行', settings: '参数',
  attendance: '考勤', staff_payroll: '考勤设置', duty: '上下班', salary_rates: '工资标准', currency_moves: '货币登记',
  risk_alerts: '风险提醒', loans: '贷款', loan_periods: '还款计划', term_deposits: '定期', terms: '学期', wealth_holdings: '理财',
  cash_counts: '轧账', savings_interest_switches: '活期计息开关记录', float_adds: '补拿备用金', legacy_entries: '旧台账明细',
};
const TERM: Fields = {
  id: null, name: '学期名称', starts_on: '开始日期', ends_on: '结束日期', closed_at: '结转时间', closed_by: ['结转人', person],
};
// 风险提醒 detail keys (PHASE-2.md §12), by kind.
const ALERT_DETAIL: Fields = {
  amount: ['金额', amount], loan_amount: ['大额贷款提醒线', amount], score: '信用分', loan_score: ['信用分提醒线', unit('分')],
  loan_no: '贷款编号', seq: ['逾期的一期', (v) => (typeof v === 'number' ? `第 ${v} 期` : show(v))], remaining: ['剩余本金', amount],
  txn_no: '流水号', limit: ['单笔限额', amount], ratio: ['提醒线', unit('%')], principal: ['本金', amount], count: ['笔数', unit('笔')],
  original_no: '原流水号', minutes: ['时长', unit('分钟')], key: ['参数', words(SETTINGS)], before: ['修改前', setting],
  after: ['修改后', setting], delta: ['变动', signed('分')], reason: ['原因', reason], stock: ['库存', unit('件')],
  safety_stock: ['安全库存', unit('件')], name: '名称', by: ['发现于', words({ teller: '柜员下班', review: '复核' })], diff: ['差额', diff],
  note: '说明', type: ['类型', words(TXN_TYPES)], occurred_at: '发生时间', enabled: '开启', students: ['涉及学生', unit('位')],
};
const TABLE_FIELDS: Record<string, Fields> = {
  students: {
    student_no: '学号', user_id: null, name: '姓名', class_no: '班号', cohort: '学届', opened_at: null, division: ['学部', words(DIVISIONS)],
    status: ['状态', words({ normal: '正常', frozen: '冻结', graduated: '毕业', closed: '已注销' })],
  },
  profiles: {
    id: null, login_kind: ['账号类型', words({ student: '学生', staff: '工作人员' })], login_id: '账号', display_name: '姓名',
    must_change_password: '需要修改密码', disabled: '停用', created_at: null, closed_at: '注销时间',
  },
  user_roles: { user_id: null, role: ['身份', words(ROLES)] },
  products: {
    id: null, name: '名称', image_path: null, price: ['价格', amount], cost: ['成本', amount], category: '分类', listed: '上架',
    stock: ['库存', unit('件')], safety_stock: ['安全库存', unit('件')], updated_at: null, low: '库存不足',
  },
  currency_issues: {
    id: null, batch_no: '批次号', issued_on: '发行日期', denominations: ['面额', cash], total: ['总额', amount], purpose: '用途',
    approver_name: '审批人', created_by: null, created_at: null,
  },
  currency_moves: {
    id: null, kind: ['类型', words({ baseline: '期初现金', issue: '发行', recover: '回收', destroy: '销毁', correction: '更正' })],
    batch_no: '批次号', on_date: '日期', denominations: ['面额', cash], total: ['总额', amount], reason: '原因', approver_name: '审批人',
    corrects: null, created_by: null, created_at: null,
  },
  settings: { key: ['参数', words(SETTINGS)], value: ['取值', setting], updated_by: null, updated_at: null },
  attendance: {
    id: null, user_id: ['工作人员', person], day: '日期', shift: ['班次', words(SHIFTS)], role: ['身份', words(ROLES)],
    status: ['状态', words({ pending: '待审', confirmed: '有效', rejected: '未通过' })], signed_at: '记录时间', signed_by: ['记录人', person],
    note: '说明', reviewed_by: ['审核人', person], reviewed_at: '审核时间', salary_txn: null, pay: ['工资', amount],
    voided_at: '作废时间', voided_by: ['作废人', person],
  },
  staff_payroll: { user_id: ['工作人员', person], attendance: '参与考勤', account: '工资账户' },
  duty: { id: null, user_id: ['工作人员', person], started_at: '上班时间', ended_at: '下班时间', txns: ['业务笔数', unit('笔')] },
  salary_rates: { role: ['身份', words(ROLES)], shift: ['班次', words(SHIFTS)], amount: ['金额', amount], updated_by: null, updated_at: null },
  risk_alerts: {
    id: null, at: '时间', kind: ['种类', words(ALERT_KINDS)], target: null, student_no: '学号', staff_id: ['经办人', person],
    detail: ['详情', ALERT_DETAIL], status: ['状态', words(ALERT_STATUS)], handled_by: ['处理人', person], handled_at: '处理时间',
    note: '处理说明',
  },
  loans: {
    id: null, loan_no: '贷款编号', student_no: '学号', principal: ['本金', amount], remaining: ['剩余本金', amount], rate: ['周利率', rate],
    score: '放款时信用分', plan: ['还款方式', words({ installment: '分期还', bullet: '一次还清' })], periods: '期数', purpose: '用途',
    disbursed_via: ['放款方式', words(PAYMENTS)], interest_centi: ['利息', amountCenti],
    status: ['状态', words({ active: '还款中', overdue: '已逾期', closed: '已结清', reversed: '已作废' })], loan_txn: null,
    opened_on: '放款日期', closed_on: '结清日期', terminated_at: '终止时间', terminated_by: ['终止人', person], terminate_reason: '终止原因',
    operator_id: ['经办人', person],
  },
  loan_periods: {
    loan_id: null, seq: ['期次', (v) => (typeof v === 'number' ? `第 ${v} 期` : show(v))], due_on: '应还日期', principal: ['应还本金', amount],
    paid: ['已还', amount], overdue_at: '逾期时间',
  },
  term_deposits: {
    id: null, student_no: '学号', principal: ['本金', amount], weeks: ['存期', unit('周')], rate: ['周利率', rate], opened_on: '存入日期',
    matures_on: '到期日期', status: ['状态', words({ open: '存期中', matured: '已到期', early: '已提前支取', reversed: '已作废' })],
    open_txn: null, close_txn: null, interest_centi: ['利息', amountCenti], expected_centi: ['到期利息', amountCenti],
  },
  terms: TERM,
  wealth_holdings: {
    id: null, student_no: '学号', product: ['品种', words(PRODUCTS)], principal: ['本金', amount], weeks: ['期限', unit('周')],
    opened_on: '买入日期', starts_on: '起息日期', matures_on: '到期日期', value_centi: ['市值', amountCenti], valued_to: '估值日期',
    status: ['状态', words({ open: '持有中', matured: '已到期', redeemed: '已卖出', liquidated: '已平仓', reversed: '已作废' })], open_txn: null, close_txn: null,
    tier: null, tier_name: '档位', multiplier: ['倍率', times], factor: ['系数', times], base: ['基础收益', rate],
    min_rate: ['每天最多亏', rate], max_rate: ['每天最多赚', rate], closed_on: '卖出日期', buy_nav: '买入净值',
    leverage: ['杠杆倍数', times], borrowed: ['借来的金额', amount], loan_rate: ['融资周利率', rate],
    interest_centi: ['累计利息', amountCenti], buy_nav_day: '买入净值日期',
  },
  cash_counts: {
    duty_id: null, float: ['备用金', cash], expected: ['应有', cash], teller_count: ['柜员实点', cash], teller_note: '柜员说明',
    review_count: ['复核实点', cash], review_note: '复核说明', reviewed_by: ['复核人', person], reviewed_at: '复核时间',
    status: ['状态', words({ open: '待下班', pending: '待复核', done: '已轧账', forced: '强制下班' })], forced_by: ['强制下班人', person],
    forced_reason: '强制下班原因',
  },
  savings_interest_switches: { id: null, at: '时间', enabled: '活期计息', actor_id: ['操作人', person] },
  float_adds: { id: null, duty_id: null, notes: ['面额', cash], total: ['金额', amount], operator_id: ['操作人', person], created_at: '时间' },
  // One line of the old paper ledger, imported by `dolphin import-history`; read only, never counted in the balance.
  legacy_entries: {
    id: null, student_no: '学号', occurred_on: '日期', kind: ['类型', words({ deposit: '存款', withdraw: '取款' })], amount: ['金额', amount],
    handler: '经办人', book_no: '册号', source_row: '台账行号', created_at: null,
  },
};

// ---- Function logs and what they record ----
export const ACTIONS: Record<string, string> = {
  'roster.import': '名册导入', 'user.reset_password': '重置密码', 'user.reissue_passwords': '重新生成初始密码', 'user.close': '注销账号',
  'login.ok': '登录成功', 'login.failed': '密码错误', 'login.locked': '登录被锁定', 'staff.import': '工作人员导入',
  'txn.reverse': '冲正', 'txn.manual': '补录流水', 'txn.correct': '编辑流水',
  'credit.adjust': '调整信用分', 'credit.switch': '信用分开关', 'interest.switch': '活期计息开关',
  'loan.terminate': '终止贷款', 'wealth.record': '登记理财行情', 'wealth.correct': '更正理财行情', 'wealth.fetch_failed': '理财取数失败',
  'salary.pay': '发放工资', 'salary.bind': '绑定工资账户', 'payroll.wrong_password': '绑定工资账户密码错误',
  'term.close': '学期结转', 'backup.create': '创建备份', 'backup.restore': '恢复备份', 'check.mismatch': '余额自检不一致',
  'job.failed': '定时任务失败', 'transfer.delete': '提前删除文件传输', 'transfer.cleanup': '清理文件传输',
  'student.graduate': '自动毕业', 'ledger.openings': '迁入期初余额', 'ledger.history': '迁入旧台账明细',
};
// A transaction (txns, and txn_result / manual_result).
const TXN: Fields = {
  id: null, seq: null, txn_no: '流水号', type: ['类型', words(TXN_TYPES)], student_no: '学号', amount: ['金额', amount],
  balance_delta: ['余额变动', num((n) => `${n < 0 ? '−' : '+'}${htb(Math.abs(n))}`)], balance_after: ['办理后余额', amount],
  cash_delta: ['现金变动', num((n) => `${n < 0 ? '−' : '+'}${htb(Math.abs(n))}`)], payment: ['支付方式', words(PAYMENTS)],
  denominations: ['收到的面额', cash], change_given: ['找零', cash],
  status: ['状态', words({ normal: '正常', reversed: '已冲正' })], reversal_of: null, reason: '原因', operator_id: ['经办人', person],
  device_id: null, offline: '离线办理', client_created_at: '设备上的时间', created_at: '发生时间', term_id: null, loan_id: null,
  wealth_id: null, entered_at: '补录时间', corrects: null, interest: null,
};
const LOGIN: Fields = { valid: '密码正确', failures: ['15 分钟内密码错误', unit('次')], locked_until: '锁定到' };
const ACTION_FIELDS: Record<string, Fields> = {
  'roster.import': { created: ['新开账户', unit('个')], updated: ['更新学生', unit('名')], graduated: ['其中已毕业', unit('名')] },
  'user.reset_password': {},
  'user.reissue_passwords': { student_nos: ['涉及学生', count('名')] },
  'user.close': { closed: ['注销账号', count('个')], cleared: ['清零金额', amount] },
  'login.ok': {}, 'login.failed': LOGIN, 'login.locked': LOGIN, 'payroll.wrong_password': LOGIN,
  'staff.import': { created: ['新建账号', unit('个')], updated: ['更新账号', unit('个')], bound: ['绑定工资账户', unit('个')] },
  'txn.reverse': TXN, 'txn.manual': TXN, 'txn.correct': TXN,
  'credit.adjust': {
    id: null, student_no: '学号', at: '时间', delta: ['变动', signed('分')], score: ['调整后信用分', unit('分')],
    rule: ['规则', words(CREDIT_RULES)], reason: '原因', ref: null, actor_id: ['调整人', person],
  },
  'credit.switch': { enabled: '开启', reason: ['原因', reason], students: ['涉及学生', unit('位')] },
  'interest.switch': { enabled: '开启' },
  'loan.terminate': { loan_no: '贷款编号', reason: '原因', txn: '流水号' },
  'wealth.record': {
    product: ['品种', words(PRODUCTS)], day: '日期', close: '收盘', prev_close: '前一天收盘', change: ['涨跌', rate],
    source: ['来源', words({ tencent: '腾讯财经', sina: '新浪财经', eastmoney: '东方财富', manual: '手动录入' })], note: '说明',
    params: null, created_by: null, created_at: null,
  },
  'wealth.correct': {
    product: ['品种', words(PRODUCTS)], day: '日期', close: '收盘', prev_close: '前一天收盘', change: ['涨跌', rate],
    source: ['来源', words({ tencent: '腾讯财经', sina: '新浪财经', eastmoney: '东方财富', manual: '手动录入' })], note: '说明',
    params: null, created_by: null, created_at: null,
  },
  // symbol is the market's code and error the data source's own message.
  'wealth.fetch_failed': { symbol: null, error: null },
  'salary.pay': { from: '起', to: '止', rate: ['工资标准', amount], rates: null, paid: ['发放', unit('人')] },
  'salary.bind': { student_no: '学号', name: '姓名' },
  'term.close': TERM,
  'backup.create': { file: '备份文件' }, 'backup.restore': { file: '备份文件' },
  // The mismatches themselves are listed by the 自检 command; the title counts them.
  'check.mismatch': {},
  // error is the database's own message, in English.
  'job.failed': { job: ['任务', words({ daily: '每日任务', weekly: '每周任务' })], day: '日期', error: null },
  'transfer.delete': { id: null, created_at: '上传时间', expires_at: '到期时间', total: null, files: ['文件', count('个')], reason: '原因' },
  'student.graduate': { day: '日期', count: ['毕业学生', unit('名')], student_nos: ['涉及学生', count('名')] },
  // Run on the server by `dolphin import-openings`, with no actor: one 期初余额 entry per student.
  'ledger.openings': { students: ['迁入学生', unit('名')], total: ['合计', amount], skipped: '跳过的学号' },
  // Run on the server by `dolphin import-history`: each line is also logged as a 新增旧台账明细 row.
  'ledger.history': { students: ['迁入学生', unit('名')], rows: ['明细', unit('笔')], skipped: '跳过的学号' },
  'transfer.cleanup': { expired: ['到期的取件', unit('个')], unfinished: ['没传完的发送', unit('个')], orphans: ['多余的文件', unit('个')] },
};

const OPS: Record<string, string> = { insert: '新增', update: '修改', delete: '删除' };
// A trigger row's table and operation, when the action is one.
const triggerOf = (action: string) => {
  const [table, op, ...rest] = action.split('.');
  return !rest.length && TABLES[table] && OPS[op] ? { table, op } : null;
};

// The entry's title: the action's name, "新增风险提醒" for a trigger row, 其他操作 for one without a name.
export function actionName(action: string) {
  const t = triggerOf(action);
  return ACTIONS[action] ?? (t ? `${OPS[t.op]}${TABLES[t.table]}` : '其他操作');
}
// Every action the search and the chip can name: the function logs and each table's three operations.
export const allActions = () => [
  ...Object.entries(ACTIONS),
  ...Object.entries(TABLES).flatMap(([t, n]) => Object.entries(OPS).map(([o, w]) => [`${t}.${o}`, `${w}${n}`] as [string, string])),
];
// The columns or keys of an action's entries: those of its function, or of its table.
export function fieldsOf(action: string): Fields | undefined {
  const t = triggerOf(action);
  return ACTION_FIELDS[action] ?? (t ? TABLE_FIELDS[t.table] : undefined);
}
// Whether a table's column has a name or is listed as never shown (the e2e check).
export const knownColumn = (table: string, column: string) => !!TABLE_FIELDS[table] && column in TABLE_FIELDS[table];

// The type chips: each a group of actions, by prefix (13, design system 日志（后台） 分类).
export const GROUPS: Record<string, [string, string[]]> = {
  account: ['账号与登录', ['profiles.', 'user_roles.', 'user.', 'login.', 'staff.']],
  student: ['学生', ['students.', 'student.', 'roster.']],
  txn: ['流水', ['txn.', 'ledger.', 'legacy_entries.']],
  product: ['商品', ['products.']],
  settings: ['参数', ['settings.']],
  credit: ['信用分与利率', ['credit.', 'interest.', 'savings_interest_switches.']],
  invest: ['贷款定期与理财', ['loans.', 'loan_periods.', 'loan.', 'term_deposits.', 'wealth_holdings.', 'wealth.']],
  attendance: ['考勤与工资', ['attendance.', 'staff_payroll.', 'duty.', 'salary.', 'salary_rates.', 'payroll.']],
  cash: ['轧账与货币', ['cash_counts.', 'float_adds.', 'currency_issues.', 'currency_moves.']],
  risk: ['风险提醒', ['risk_alerts.']],
  term: ['学期', ['terms.', 'term.']],
  system: ['备份与自检', ['backup.', 'check.', 'job.']],
  transfer: ['文件传输', ['transfer.']],
};
export const KINDS = Object.entries(GROUPS).map(([k, [name]]) => [k, name] as const);
// The group an action is in, or null.
export const groupOf = (action: string) => Object.keys(GROUPS).find((k) => GROUPS[k][1].some((p) => action.startsWith(p))) ?? null;

// The two sides an entry compares; 编辑流水 logs the original and both new transactions, and the new one is what it became.
const sides = (e: Pick<Entry, 'action' | 'before' | 'after'>) =>
  [asRow(e.before), e.action === 'txn.correct' ? asRow(asRow(e.after).txn) : asRow(e.after)] as const;

const isPlain = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
// A group of values read as a whole (a parameter group, an object without key names), counted rather than shown.
const isGroup = (f: string | [string, Show], v: unknown, row: Row) =>
  isPlain(v) && (typeof f === 'string' || (f[1] === setting && row.key !== 'withdraw_single_limit' && row.key !== 'withdraw_daily_limit'));
// One value through its field; a field that names its keys is not a value.
const read = (f: string | [string, Show], v: unknown, row: Row, names: Names) => (typeof f === 'string' ? show(v) : f[1](v, row, names));
// "改了 2 项" for a group of values changed in place, the way RiskAlerts writes a parameter group.
const changedItems = (a: unknown, b: unknown) =>
  `改了 ${[...new Set([...Object.keys(a as Row), ...Object.keys(b as Row)])].filter((k) => JSON.stringify((a as Row)[k]) !== JSON.stringify((b as Row)[k])).length} 项`;

// The lines of an entry once opened: each named field whose value differs between before and after, a jsonb column
// a line per key ("详情 · 涉及学生"); for a new or deleted row every field with a value. [name, value].
export function changes(e: Pick<Entry, 'action' | 'before' | 'after'>, names: Names): [string, string][] {
  const fields = fieldsOf(e.action);
  if (!fields) return [];
  const [before, after] = sides(e);
  const lines: [string, string][] = [];
  const add = (spec: Fields, b: Row, a: Row, prefix: string) => {
    // In the order the fields are listed, which is the table's own order.
    for (const k of Object.keys(spec).filter((x) => x in b || x in a)) {
      const f = spec[k];
      if (f == null) continue;
      const name = prefix + (typeof f === 'string' ? f : f[0]);
      if (Array.isArray(f) && typeof f[1] === 'object') {
        add(f[1], asRow(b[k]), asRow(a[k]), `${name} · `);
        continue;
      }
      const field = f as string | [string, Show];
      const [inB, inA] = [k in b, k in a];
      if (inB && inA && JSON.stringify(b[k]) === JSON.stringify(a[k])) continue;
      if (!(inB && inA) && (b[k] ?? a[k]) == null && !(Array.isArray(f) && f[1] === reason)) continue;
      if (inB && inA && isGroup(field, b[k], b) && isGroup(field, a[k], a)) {
        lines.push([name, changedItems(b[k], a[k])]);
        continue;
      }
      const was = inB ? read(field, b[k], b, names) : null;
      const now = inA ? read(field, a[k], a, names) : null;
      if (inB && inA) {
        if (was != null && now != null) lines.push([name, `${was} → ${now}`]);
      } else if ((was ?? now) != null) lines.push([name, (was ?? now)!]);
    }
  };
  add(fields, before, after, '');
  return lines;
}
// The uuids of people an entry names in its fields, to look up their names.
export function peopleOf(e: Pick<Entry, 'action' | 'before' | 'after'>): string[] {
  const fields = fieldsOf(e.action) ?? {};
  const ids = new Set<string>();
  const walk = (spec: Fields, r: Row) => {
    for (const [k, f] of Object.entries(spec)) {
      if (Array.isArray(f) && typeof f[1] === 'object') walk(f[1], asRow(r[k]));
      else if (Array.isArray(f) && f[1] === person && typeof r[k] === 'string') ids.add(r[k] as string);
    }
  };
  for (const r of sides(e)) walk(fields, r);
  return [...ids];
}

// The login an entry is about: profiles:<id>, or user_roles:<user_id> for a change of role.
export const profileOf = (e: Pick<Entry, 'target'>) => e.target?.match(/^(?:profiles|user_roles):(.+)$/)?.[1] ?? null;

// What the entry is about, after its title: the batch, student, product, login, setting, alert kind; for a reversal
// or an 编辑 the original transaction, for a password reset or a sign-in the login, for a backup its file.
export function subject(e: Entry, names: Names) {
  const r = e.action === 'txn.reverse' || e.action === 'txn.correct' ? asRow(e.before) : { ...asRow(e.before), ...asRow(e.after) };
  const t = triggerOf(e.action);
  if (e.action === 'user.reset_password' || e.action.startsWith('login.')) return names.get(profileOf(e) ?? '') ?? '';
  if (e.action === 'user.reissue_passwords') return `${Array.isArray(r.student_nos) ? r.student_nos.length : 0} 名学生`;
  if (e.action.startsWith('backup.')) return String(r.file ?? '');
  if (e.action === 'credit.switch' || e.action === 'interest.switch') return asRow(e.after).enabled ? '重新开启' : '暂停';
  if (t?.table === 'settings') return SETTINGS[String(r.key)] ?? '';
  if (t?.table === 'risk_alerts') return ALERT_KINDS[String(r.kind)] ?? '';
  if (t?.table === 'savings_interest_switches') return r.enabled ? '开启' : '暂停';
  if (e.action === 'transfer.delete') return `${Array.isArray(r.files) ? r.files.length : 0} 个文件`;
  if (e.action === 'check.mismatch') return `${Array.isArray(e.after) ? e.after.length : 0} 处不一致`;
  if (e.action === 'job.failed') return [r.job === 'weekly' ? '每周任务' : r.job === 'daily' ? '每日任务' : '', typeof r.day === 'string' ? monthDay(r.day) : '']
    .filter(Boolean).join(' · ');
  if (e.action === 'wealth.record' || e.action === 'wealth.correct' || t?.table === 'wealth_holdings')
    return [PRODUCTS[String(r.product)], typeof r.day === 'string' && monthDay(r.day), r.student_no].filter(Boolean).join(' · ');
  if (e.action === 'salary.pay') return typeof r.from === 'string' && typeof r.to === 'string' ? `${monthDay(r.from)} 至 ${monthDay(r.to)}` : '';
  if (e.action === 'salary.bind') return [names.get(profileOf(e) ?? ''), r.name, r.student_no].filter(Boolean).join(' · ');
  if (t?.table === 'user_roles') return [names.get(profileOf(e) ?? ''), ROLES[String(r.role)]].filter(Boolean).join(' · ');
  if (t?.table === 'salary_rates') return [ROLES[String(r.role)], SHIFTS[String(r.shift) as keyof typeof SHIFTS]].filter(Boolean).join(' · ');
  if (t?.table === 'attendance' || t?.table === 'staff_payroll' || t?.table === 'duty')
    return [names.get(String(r.user_id)), typeof r.day === 'string' && monthDay(r.day), SHIFTS[String(r.shift) as keyof typeof SHIFTS]]
      .filter(Boolean).join(' · ');
  if (t?.table === 'loan_periods') return typeof r.seq === 'number' ? `第 ${r.seq} 期` : '';
  return [...new Set([r.batch_no, r.txn_no, r.loan_no, r.name ?? r.display_name, r.student_no ?? r.login_id])]
    .filter((v) => typeof v === 'string' || typeof v === 'number').filter((v) => v !== '' && !UUID.test(String(v))).join(' · ');
}
