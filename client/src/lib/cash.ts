// Cash at the counter: notes counted per face value ({"10": 2, "5": 1}), the payout for a withdrawal, a cash loan and
// the change for a cash purchase. Faces come from settings.denominations.
export type Counts = Record<string, number>;

export const cashTotal = (counts: Counts) => Object.entries(counts).reduce((sum, [face, n]) => sum + Number(face) * n, 0);

// The fewest notes that make every value from 0 to `top` out of `faces`, at most limit(face) of each; equally few,
// more of the larger faces. Faces are taken from the smallest up, so the last one chosen is the largest: for a value,
// the most of it that still gives the fewest notes, and the rest is the best of the smaller faces (which is itself
// the fewest notes there, or the whole would not be the fewest). Answers how to make a value, or null.
function fewestNotes(top: number, faces: number[], limit: (face: number) => number) {
  const order = [...new Set(faces)].filter((f) => f > 0).sort((a, b) => a - b);
  let best = Array.from({ length: top + 1 }, (_, v) => (v === 0 ? 0 : Infinity));
  const takes: number[][] = [];
  for (const face of order) {
    const next = best.slice();
    const take = new Array<number>(top + 1).fill(0);
    const most = limit(face);
    for (let v = face; v <= top; v++) {
      if (most === Infinity) { // any number: one more of this face on the best for v − face
        const n = next[v - face] + 1;
        if (n <= next[v]) { next[v] = n; take[v] = take[v - face] + 1; }
        continue;
      }
      for (let k = 1; k <= most && k * face <= v; k++) {
        const n = best[v - k * face] + k;
        if (n <= next[v]) { next[v] = n; take[v] = k; } // equal: the larger k, more of this (larger) face
      }
    }
    best = next;
    takes.push(take);
  }
  return (value: number): Counts | null => {
    if (value > top || best[value] === Infinity) return null;
    const counts: Counts = {};
    for (let i = order.length - 1, v = value; i >= 0; i--) {
      const k = takes[i][v];
      if (k) counts[order[i]] = k;
      v -= k * order[i];
    }
    return counts;
  };
}

// 配钞 (design system CounterServicePage「配钞」): the notes to pay `amount` with out of the cash box (`box`, the
// duty's expected notes; a face short counts 0). The fewest notes that make it exactly, equally few the larger faces
// first. When the box cannot make it: the most it can pay up to the amount (`paid`, with those notes), how much is
// short, and the fewest notes of any number to fetch for the shortfall (`fetch`). The server pays out by the same rule.
export type Payout = { counts: Counts; paid: number; short: number; fetch: Counts; inBox: number };
export function planPayout(amount: number, box: Counts, faces: number[]): Payout {
  const have = (face: number) => Math.max(0, Math.floor(box[face] ?? 0));
  const inBox = faces.reduce((sum, f) => sum + f * have(f), 0);
  const make = fewestNotes(Math.min(amount, inBox), faces, have);
  let paid = Math.min(amount, inBox);
  let counts = make(paid);
  while (!counts) counts = make(--paid); // 0 is always made
  const short = amount - paid;
  const fetch = short ? fewestNotes(short, faces, () => Infinity)(short) ?? {} : {};
  return { counts, paid, short, fetch, inBox };
}

// The notice over a payout the box cannot make: what it can pay, what is short and which notes to fetch for it.
export function payoutShort(amount: number, p: Payout) {
  const f = (n: number) => n.toLocaleString('en-US');
  return {
    title: `储蓄盒里的零钱凑不出 ${f(amount)} HTB`,
    text: `${p.inBox < amount ? `储蓄盒里只有 ${f(p.inBox)} HTB` : `现有零钱最多付 ${f(p.paid)} HTB`}，还差 ${f(p.short)} HTB。`
      + `请再拿 ${f(p.short)} HTB 备用金（${describeCash(p.fetch)}）放进储蓄盒，登记后再办理。`,
  };
}

// The box with the notes just taken in added (a cash purchase pays its change after the student's notes go in).
export const addCash = (box: Counts, more: Counts): Counts =>
  Object.fromEntries([...new Set([...Object.keys(box), ...Object.keys(more)])].map((f) => [f, Math.max(0, box[f] ?? 0) + (more[f] ?? 0)]));

// "10 元 × 2 张、5 元 × 1 张", largest face first, empty faces left out.
export const describeCash = (counts: Counts) =>
  Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => Number(b) - Number(a))
    .map(([face, n]) => `${face} 元 × ${n} 张`)
    .join('、');

// Only the faces with notes, as the RPCs take them.
export const nonEmpty = (counts: Counts): Counts => Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));

// A number in the 下班总结 cash table: notes short as "少 N 张", an amount short with −; `short` draws it in danger.
export const cashCell = (n: number, notes: boolean) => ({
  text: n >= 0 ? n.toLocaleString('en-US') : notes ? `少 ${-n} 张` : `−${(-n).toLocaleString('en-US')}`,
  short: n < 0,
});

// 轧账 (PHASE-2.md §7.1): the notes counted in the box against what it should hold, per face: counted − expected,
// for every face the box should hold. The server works it out the same way and its answer (NOTE_REQUIRED.diff) wins.
export const compareCash = (expected: Counts, counted: Counts): Counts =>
  Object.fromEntries(Object.entries(expected).map(([face, n]) => [face, (counted[face] ?? 0) - n]));
export const isBalanced = (diff: Counts) => Object.values(diff).every((n) => n === 0);

// One face on its card: 相符, 多 2 张, 少 1 张.
export const diffNotes = (n: number) => (n === 0 ? '相符' : n > 0 ? `多 ${n} 张` : `少 ${-n} 张`);

// The whole box: 平, 多 5 HTB, 少 3 HTB, or 面额不对 when the amounts agree but the faces do not.
export function diffAmount(diff: Counts) {
  const total = cashTotal(diff);
  return isBalanced(diff) ? '平' : total > 0 ? `多 ${total.toLocaleString('en-US')} HTB`
    : total < 0 ? `少 ${(-total).toLocaleString('en-US')} HTB` : '面额不对';
}

// The faces that differ, largest first: "5 元少 1 张，2 元多 1 张".
export const diffFaces = (diff: Counts) =>
  Object.entries(diff).filter(([, n]) => n !== 0).sort(([a], [b]) => Number(b) - Number(a))
    .map(([face, n]) => `${face} 元${diffNotes(n)}`).join('，');

// The line under the 下班总结 cash table (data.md 现金表): how the teller's count checked against what the box should
// hold, with the reason; without a count (强制下班) the accountant counts at the review.
export function checkLine(diff: Counts | null, note?: string | null) {
  if (!diff) return '核对：强制下班，没有柜员实点，复核时重新点数。';
  if (isBalanced(diff)) return '核对：平账。';
  return `核对：${diffAmount(diff)}（${diffFaces(diff)}）。${note?.trim() ? `原因：${note.trim()}。` : ''}`;
}

// A count as a row group of the cash table: notes and their amounts per face, and the amount in all.
export const countGroup = (label: string, counts: Counts) => ({
  label, counts, amounts: Object.fromEntries(Object.entries(counts).map(([f, n]) => [f, Number(f) * n])), total: cashTotal(counts),
});

// The notes of one cash business, largest face first: "收 10 元 × 2、5 元 × 1"; an exchange gives change
// ("收 10 元 × 2，找 2 元 × 1"), anything else pays out ("付 10 元 × 3").
export function cashNotes(income: Counts | null, payout: Counts | null, type: string) {
  const list = (c: Counts) => Object.entries(c).filter(([, n]) => n > 0).sort(([a], [b]) => Number(b) - Number(a))
    .map(([face, n]) => `${face} 元 × ${n}`).join('、');
  return [income && list(income) && `收 ${list(income)}`, payout && list(payout) && `${type === 'purchase' ? '找' : '付'} ${list(payout)}`]
    .filter(Boolean).join('，');
}

// The 轧账 page, or one duty's 复核 page, with the list's filters (tab, user, day) kept in the address.
export function cashHref(params: Record<string, string | undefined>, duty?: string) {
  const query = new URLSearchParams(Object.entries(params).filter((p): p is [string, string] => !!p[1])).toString();
  return `/admin/cash${duty ? `/${duty}` : ''}${query ? `?${query}` : ''}`;
}
