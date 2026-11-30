import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { checkLine, compareCash, countGroup, diffAmount, diffFaces, isBalanced, type Counts } from './cash';
import { renderDoc, type CashGroup } from './doc';
import { AppError } from './errors';
import { formatAmount, formatTime, shanghai } from './format';
import { readKept, writeKept } from './accounts';
import { call } from './rpc';
import { supabase } from './supabase';
import { KINDS } from './txns';

// 上班 / 下班 (PHASE-1.md §6.9): a teller serves at the counter only while on duty.
export type Duty = { id: string; user_id: string; started_at: string; ended_at: string | null; txns: number | null };

// The open duty, or null. The last answer is kept on the device, so the counter reloaded offline still knows.
const key = (uid: string) => `dolphin.duty:${uid}`;
export function useDuty(uid: string, enabled = true) {
  return useQuery({
    queryKey: ['duty', uid],
    enabled,
    initialData: () => {
      try {
        const saved = readKept(key(uid));
        return saved === null ? undefined : (JSON.parse(saved) as Duty | null);
      } catch {
        return undefined;
      }
    },
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('duty').select('id,user_id,started_at,ended_at,txns')
        .eq('user_id', uid).is('ended_at', null).maybeSingle();
      if (error) throw error;
      writeKept(uid, key(uid), JSON.stringify(data));
      return data as Duty | null;
    },
  });
}

// A duty left open overnight: the open one began before today (Asia/Shanghai). The counter does nothing until it ends.
const dayOf = (d: Date) => { const t = shanghai(d); return `${t.year}-${t.month.padStart(2, '0')}-${t.day.padStart(2, '0')}`; };
export const staleDuty = (d: Duty | null | undefined) => !!d && dayOf(new Date(d.started_at)) < dayOf(new Date());

// A business the server refused for a duty left open overnight (STALE_DUTY): 上班 is read again, so once the visit ends
// the counter shows the card that asks for 下班. One refused as off duty (OFF_DUTY: the president or the bank admin
// ended the duty, 强制下班) reads 上班 again too, and the counter then ends the visit.
export function useStaleRefusal() {
  const queryClient = useQueryClient();
  return (err: unknown) => {
    if (err instanceof AppError && (err.code === 'STALE_DUTY' || err.code === 'OFF_DUTY')) queryClient.invalidateQueries({ queryKey: ['duty'] });
  };
}

// 上下班记录 (design system Attendance): the duties begun from `from` to `to`, newest first, 20 a page (duty_history).
// Each with its transactions, its 补拿备用金, its 轧账 status (null: begun before there was a 备用金) and its shifts.
export type DutyEntry = {
  id: string; user_id: string; name: string; started_at: string; ended_at: string | null; txns: number; status: 'open' | 'pending' | 'done' | 'forced' | null;
  float_adds: number; shifts: { day: string; shift: 'am' | 'pm' }[];
};
export function useDutyHistory(uid: string, from: string, to: string) {
  return useInfiniteQuery({
    queryKey: ['duty', 'history', uid, from, to],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => call<DutyEntry[]>('duty_history', { p_from: from, p_to: to, p_before: pageParam, p_limit: 20 }),
    getNextPageParam: (last) => (last.length === 20 ? last[19].id : undefined),
  });
}

// 上班's default 备用金 (default_float): what the teller counted at the last 下班, as the accountant corrected it.
export const defaultFloat = () => call<Counts>('default_float', {});

type Row = {
  txn_no: string; type: keyof typeof KINDS; amount: number; balance_delta: number; payment: 'account' | 'cash' | null;
  status: 'normal' | 'reversed'; created_at: string; student_no: string; name: string | null;
};

// Every transaction the teller made since 上班 (or in the duty `id`), by time: read by the server (duty_txns), as
// end_duty counts them, since a teller reads only today's 流水 and a duty may run past midnight.
async function dutyTxns(id?: string) {
  const { data, error } = await supabase.rpc('duty_txns', id ? { p_duty_id: id } : {});
  if (error) throw error;
  return data as Row[];
}

// The cash of a duty by face value (duty_cash; the open one without `id`): the 备用金, what came in and went out,
// what the box should hold, leaving out the transactions reversed within the duty, and each cash business by time.
type CashPart = Omit<CashGroup, 'label' | 'strong'>;
export type CashTxn = {
  txn_no: string; created_at: string; type: keyof typeof KINDS; student_no: string; name: string | null; amount: number;
  payment: 'account' | 'cash' | null; status: 'normal' | 'reversed'; income: Counts | null; payout: Counts | null;
};
// 补拿备用金 (add_float): the notes fetched into the box during the duty, already in its float.
export type FloatAdd = { id: string; created_at: string; notes: Counts; total: number; operator_id: string; operator_name: string };
export type DutyCash = {
  denominations: number[]; float: CashPart; income: CashPart; payout: CashPart; expected: CashPart; cash_txns: CashTxn[]; float_adds: FloatAdd[];
};
export const dutyCash = (id?: string) => call<DutyCash>('duty_cash', id ? { p_duty_id: id } : {});

// 补拿备用金 to the open duty: `id` made when the sheet opens, so a repeat returns the same fetch.
export const addFloat = (id: string, notes: Counts) => call<DutyCash & { float_add: FloatAdd }>('add_float', { p_id: id, p_float: notes });

// 轧账 of one duty (PHASE-2.md §7, cash_reviews): what the box should hold, what the teller and the accountant counted,
// and the difference by the accountant's count when there is one; null counts before any.
export type CashStatus = 'open' | 'pending' | 'forced' | 'done';
export type CashReview = {
  duty_id: string; user_id: string; name: string; started_at: string; ended_at: string | null; status: CashStatus;
  float: Counts; expected: Counts; teller_count: Counts | null; teller_note: string | null; review_count: Counts | null;
  review_note: string | null; count: Counts | null; diff: Counts | null; balanced: boolean | null; expected_total: number;
  teller_total: number | null; count_total: number | null; diff_total: number | null; reviewed_by: string | null;
  reviewer_name: string | null; reviewed_at: string | null; forced_by: string | null; forced_reason: string | null;
  overdue: boolean; reversed: { txn_no: string; reversed_at: string }[];
};

// How many transactions the teller made since 上班: what end_duty checks when 下班 skips the summary.
export async function dutyCount() {
  return (await dutyTxns()).length;
}

// 下班总结 (design system data.md): every transaction of the duty by time, with the totals, the cash table with the
// teller's count and how it checked (`mine`; null without one, 强制下班), the 补拿备用金, how the review found the box
// (`review`, once reviewed) and lines to sign.
function summaryPages(teller: string, start: string, end: string, rows: Row[], cash: DutyCash,
  mine: { counts: Counts; diff: Counts; note: string } | null, review?: string) {
  const live = rows.filter((r) => r.status === 'normal');
  const sum = (type: string) => live.filter((r) => r.type === type).reduce((s, r) => s + r.amount, 0);
  const count = (type: string) => rows.filter((r) => r.type === type).length;
  const adds = cash.float_adds ?? [];
  const notes = (c: Counts) => Object.entries(c).filter(([, n]) => n > 0).sort(([a], [b]) => Number(b) - Number(a)).map(([f, n]) => `${f}元 × ${n}`).join('、');
  return renderDoc('柜员下班总结', `${teller} · 打印于 ${formatTime(new Date().toISOString(), new Date(0))}`, [
    { kind: 'heading', text: `${teller} · ${formatTime(start, new Date(0))} 上班 至 ${formatTime(end, new Date(0))} 下班` },
    { kind: 'stats', items: [
      ['业务笔数', `${rows.length} 笔`], ['存款', `${formatAmount(sum('deposit'))} HTB · ${count('deposit')} 笔`],
      ['取款', `${formatAmount(sum('withdraw'))} HTB · ${count('withdraw')} 笔`], ['兑换', `${formatAmount(sum('purchase'))} HTB · ${count('purchase')} 笔`],
    ] },
    { kind: 'table', head: ['时间', '交易号', '学生', '学号', '业务', '金额', '状态'],
      rows: rows.map((r) => [formatTime(r.created_at).split(' ')[1], r.txn_no, r.name ?? '',
        r.student_no, KINDS[r.type].title + (['purchase', 'loan', 'repay'].includes(r.type) ? (r.payment === 'cash' ? '（现金）' : '（账户）') : ''), r.amount,
        r.status === 'reversed' ? '已冲正' : '正常']) },
    { kind: 'cash', title: '本次上班现金（不含已冲正的业务）', faces: cash.denominations,
      counted: mine && countGroup('实点', mine.counts), check: [checkLine(mine?.diff ?? null, mine?.note), ...(review ? [review] : [])],
      adds: adds.map((a) => ({ time: formatTime(a.created_at).split(' ')[1], notes: notes(a.notes), total: a.total, by: a.operator_name })),
      groups: [
        { label: '备用金', ...cash.float, ...(adds.length ? { note: `含补拿 ${adds.length} 次` } : {}) }, { label: '收入', ...cash.income },
        { label: '付出', ...cash.payout }, { label: '应有', ...cash.expected, strong: true },
      ] },
    { kind: 'text', text: '核对无误后签字，交银行管理员留存。' },
    { kind: 'sign', labels: ['柜员签字', '复核人签字', '日期'] },
  ]);
}

// 下班总结 at 下班: the open duty so far, with the teller's count. Answers the pages and how many transactions they
// list (end_duty checks the number).
export async function dutySummary(duty: Duty, teller: string, mine: { counts: Counts; diff: Counts; note: string } | null) {
  const [rows, cash] = await Promise.all([dutyTxns(), dutyCash()]);
  return { pages: await summaryPages(teller, duty.started_at, new Date().toISOString(), rows, cash, mine), count: rows.length };
}

// The 轧账 row of an ended duty as the summary needs it: what the box should have held at 下班, the teller's count and
// reason, and the reviewer's.
export type DutyCount = {
  expected: Counts | null; teller_count: Counts | null; teller_note: string | null; review_count: Counts | null; review_note: string | null;
  status: CashStatus;
};
export async function dutyCountOf(id: string) {
  const { data, error } = await supabase.from('cash_counts').select('expected,teller_count,teller_note,review_count,review_note,status')
    .eq('duty_id', id).maybeSingle();
  if (error) throw error;
  return data as DutyCount | null;
}

// "复核：平账。" or "复核：少 2 HTB（5 元少 1 张）。原因：……", by the count that stood at the review.
export function reviewLine(expected: Counts, count: Counts, note?: string | null) {
  const diff = compareCash(expected, count);
  return `复核：${isBalanced(diff) ? '平账' : `${diffAmount(diff)}（${diffFaces(diff)}）`}。${note?.trim() ? `原因：${note.trim()}。` : ''}`;
}

// 下班总结 of an ended duty, printed again (design system Attendance 打印以前的总结): as at its 下班, the teller's count
// as entered then, and once reviewed the review's finding under the table.
export async function pastSummary(duty: { id: string; started_at: string; ended_at: string }, teller: string, c: DutyCount | null) {
  const [rows, cash] = await Promise.all([dutyTxns(duty.id), dutyCash(duty.id)]);
  const expected = c?.expected ?? cash.expected.counts;
  const mine = c?.teller_count ? { counts: c.teller_count, diff: compareCash(expected, c.teller_count), note: c.teller_note ?? '' } : null;
  const count = c?.review_count ?? c?.teller_count;
  const review = c?.status === 'done' && count ? reviewLine(expected, count, c.review_note) : undefined;
  return summaryPages(teller, duty.started_at, duty.ended_at, rows, cash, mine, review);
}

// The file a duty's summary prints to: 下班总结-王小林-11月29日 12:30.pdf, by when it ended.
export const summaryName = (teller: string, end: string) => `下班总结-${teller}-${formatTime(end)}.pdf`;
