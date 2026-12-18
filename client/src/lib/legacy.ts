// 旧台账明细 (design system data.md「旧台账明细」, PHASE-2.md §14.2): every deposit and withdrawal of the paper ledger
// before the move, read with legacy_entries_of. Only shown: they are not businesses and no balance counts them. Loads on
// its own, as the unit tests load it.
import type { Txn } from './txns';

// One line of the old ledger: its line number, the day (Asia/Shanghai, date only), 存 or 取, HTB, and the handler and
// book as the ledger wrote them.
export type LegacyEntry = {
  source_row: number; occurred_on: string; kind: 'deposit' | 'withdraw'; amount: number; handler: string | null; book_no: string | null;
};

const amount = (n: number) => Math.abs(n).toLocaleString('en-US');
const signed = (n: number) => `${n < 0 ? '−' : '+'}${amount(n)}`;
const thisYear = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric' }).format(now);

// 10月9日 within the current year, 2018年10月9日 before it.
export function legacyDate(day: string, now = new Date()) {
  const [y, m, d] = day.split('-');
  return `${y === thisYear(now) ? '' : `${y}年`}${Number(m)}月${Number(d)}日`;
}

// How many lines, what went in and out, and the net: it equals the student's 期初 (0 without one), as the import checks.
export function legacyTotals(entries: LegacyEntry[]) {
  const saved = entries.reduce((s, e) => s + (e.kind === 'deposit' ? e.amount : 0), 0);
  const taken = entries.reduce((s, e) => s + (e.kind === 'withdraw' ? e.amount : 0), 0);
  return { count: entries.length, saved, taken, net: saved - taken };
}

// A student with an 期初 has lines adding up to it; one without has lines netting to 0.
export const hasOpening = (entries: LegacyEntry[]) => legacyTotals(entries).net !== 0;

// The sheet's text: "共 26 笔，存入 +1,340 HTB，取出 −1,206 HTB，合计等于期初金额，不另计入余额。", or for a student without an
// 期初 "…合计 0 HTB，不计入余额。"; no 取出 when nothing was taken out.
export function legacyText(entries: LegacyEntry[]) {
  const { count, saved, taken, net } = legacyTotals(entries);
  const parts = [`共 ${count} 笔`, `存入 ${signed(saved)} HTB`, ...(taken ? [`取出 ${signed(-taken)} HTB`] : [])];
  return `${parts.join('，')}，${net ? '合计等于期初金额，不另计入余额' : '合计 0 HTB，不计入余额'}。`;
}

// A line as TxnList shows it: 存款 · 旧台账 or 取款 · 旧台账, the day and the handler, and the signed amount. No balance
// after it: added up in the ledger's order some students go below 0 on the way.
export function legacyTxn(e: LegacyEntry, now = new Date()): Txn {
  const deposit = e.kind === 'deposit';
  return {
    key: `legacy-${e.source_row}`,
    icon: deposit ? 'deposit' : 'withdraw',
    kind: deposit ? 'dc-kind-save' : 'dc-kind-withdraw',
    title: `${deposit ? '存款' : '取款'} · 旧台账`,
    time: legacyDate(e.occurred_on, now) + (e.handler ? ` · 经办人 ${e.handler}` : ''),
    amount: deposit ? e.amount : -e.amount,
    paid: e.amount,
    note: deposit ? '存入' : '取出',
  };
}
