// node src/lib/cash.test.mjs — counting notes, payout and change.
import assert from 'node:assert/strict';
const { cashTotal, describeCash, nonEmpty, cashCell } = await import('./cash.ts');
assert.equal(cashTotal({ 10: 2, 5: 1, 1: 0 }), 25);
assert.equal(describeCash({ 5: 1, 10: 2, 2: 0 }), '10 元 × 2 张、5 元 × 1 张');
assert.deepEqual(nonEmpty({ 10: 0, 5: 2 }), { 5: 2 });
assert.deepEqual(cashCell(1200, false), { text: '1,200', short: false });
assert.deepEqual(cashCell(0, true), { text: '0', short: false });
assert.deepEqual(cashCell(-1, true), { text: '少 1 张', short: true });
assert.deepEqual(cashCell(-1500, false), { text: '−1,500', short: true });
console.log('cash ok');

// 轧账: counted − expected per face; a face short in the box (expected −1) counts against nothing.
const { compareCash, isBalanced, diffNotes, diffAmount, diffFaces, cashNotes, cashHref } = await import('./cash.ts');
const expected = { 1: 30, 2: 14, 5: 2, 10: 3 };
assert.deepEqual(compareCash(expected, { 1: 30, 2: 14, 5: 2, 10: 3 }), { 1: 0, 2: 0, 5: 0, 10: 0 });
assert.deepEqual(compareCash(expected, { 1: 30, 2: 15, 5: 1 }), { 1: 0, 2: 1, 5: -1, 10: -3 });
assert.deepEqual(compareCash({ 1: 19, 10: -1 }, { 1: 19, 10: 0 }), { 1: 0, 10: 1 });
assert.equal(isBalanced({ 1: 0, 2: 0 }), true);
assert.equal(isBalanced({ 1: 0, 2: -1 }), false);
assert.equal(diffNotes(0), '相符');
assert.equal(diffNotes(2), '多 2 张');
assert.equal(diffNotes(-1), '少 1 张');
assert.equal(diffAmount({ 1: 0, 5: 0 }), '平');
assert.equal(diffAmount({ 1: 0, 10: -1 }), '少 10 HTB');
assert.equal(diffAmount({ 5: 1 }), '多 5 HTB');
assert.equal(diffAmount({ 1: 1, 2: 2, 5: -1 }), '面额不对');
assert.equal(diffFaces({ 1: 0, 2: 1, 5: -1, 10: 0 }), '5 元少 1 张，2 元多 1 张');
assert.equal(cashNotes({ 5: 1, 10: 2 }, null, 'deposit'), '收 10 元 × 2、5 元 × 1');
assert.equal(cashNotes(null, { 1: 1, 2: 1, 10: 1 }, 'withdraw'), '付 10 元 × 1、2 元 × 1、1 元 × 1');
assert.equal(cashNotes({ 10: 2 }, { 2: 1 }, 'purchase'), '收 10 元 × 2，找 2 元 × 1');
assert.equal(cashNotes({ 10: 2 }, {}, 'purchase'), '收 10 元 × 2');
assert.equal(cashNotes(null, { 10: 2 }, 'reversal'), '付 10 元 × 2');
assert.equal(cashHref({ tab: undefined, user: '', day: undefined }), '/admin/cash');
assert.equal(cashHref({ tab: 'done', user: 'u1', day: '2026-11-13' }, 'd1'), '/admin/cash/d1?tab=done&user=u1&day=2026-11-13');
console.log('cash diff ok');

// 配钞 (design system CounterServicePage「配钞」), the same table the server checks against: the amount, the notes in the
// box (duty_cash expected; a face short counts 0), the faces → the notes to pay, how much they make, what is short and
// the notes to fetch for it. The fewest notes that make it exactly; equally few, the larger faces first.
const { planPayout, payoutShort, addCash } = await import('./cash.ts');
const F = [1, 2, 5, 10];
const payouts = [
  // amount  box                                   faces       counts                         paid  short fetch
  [0,        { 1: 5, 2: 5, 5: 5, 10: 5 },          F,          {},                            0,    0,    {}],
  [28,       { 1: 5, 2: 5, 5: 5, 10: 5 },          F,          { 10: 2, 5: 1, 2: 1, 1: 1 },   28,   0,    {}],
  [25,       { 1: 12, 2: 6, 5: 1, 10: 3 },         F,          { 10: 2, 5: 1 },               25,   0,    {}],
  [20,       { 1: 0, 2: 10, 5: 0, 10: 1 },         F,          { 10: 1, 2: 5 },               20,   0,    {}],
  [6,        { 1: 0, 2: 3, 5: 1, 10: 0 },          F,          { 2: 3 },                      6,    0,    {}], // greedy takes the 5 and is stuck
  [13,       { 1: 0, 2: 4, 5: 1, 10: 1 },          F,          { 5: 1, 2: 4 },                13,   0,    {}], // greedy takes the 10 and is stuck
  [8,        { 1: 4, 2: 3, 5: 2, 10: 0 },          F,          { 5: 1, 2: 1, 1: 1 },          8,    0,    {}],
  [37,       { 1: 1, 2: 0, 5: 0, 10: 4 },          F,          { 10: 3, 1: 1 },               31,   6,    { 5: 1, 1: 1 }], // box holds 41
  [37,       { 1: 5, 2: 0, 5: 0, 10: 2 },          F,          { 10: 2, 1: 5 },               25,   12,   { 10: 1, 2: 1 }], // box holds 25 in all
  [3,        { 1: 0, 2: 2, 5: 0, 10: 0 },          F,          { 2: 1 },                      2,    1,    { 1: 1 }],
  [15,       { 1: 0, 2: 0, 5: 0, 10: 0 },          F,          {},                            0,    15,   { 10: 1, 5: 1 }], // empty box
  [12,       { 1: 2, 2: -1, 5: 1, 10: -3 },        F,          { 5: 1, 1: 2 },                7,    5,    { 5: 1 }], // short faces count 0
  [4,        { 1: 5, 2: 5, 3: 5 },                 [1, 2, 3],  { 3: 1, 1: 1 },                4,    0,    {}], // 3+1 or 2+2: the larger face
  [9,        { 1: 1, 2: 1, 5: 1, 10: 1 },          F,          { 5: 1, 2: 1, 1: 1 },          8,    1,    { 1: 1 }], // 10 alone is too much
];
for (const [amount, box, faces, counts, paid, short, fetch] of payouts) {
  const p = planPayout(amount, box, faces);
  assert.deepEqual([p.counts, p.paid, p.short, p.fetch], [counts, paid, short, fetch], `配钞 ${amount} from ${JSON.stringify(box)}`);
  assert.equal(cashTotal(p.counts), paid);
}

// Against every way to pay, for small boxes: never more notes, and the same notes when it is exact.
const ways = (amount, box) => {
  const out = [];
  for (let a = 0; a <= box[10]; a++) for (let b = 0; b <= box[5]; b++) for (let c = 0; c <= box[2]; c++) for (let d = 0; d <= box[1]; d++)
    if (a * 10 + b * 5 + c * 2 + d === amount) out.push({ 10: a, 5: b, 2: c, 1: d });
  return out;
};
const notes = (c) => Object.values(c).reduce((s, n) => s + n, 0);
for (let i = 0; i < 300; i++) {
  const box = { 1: i % 4, 2: (i >> 2) % 5, 5: (i >> 4) % 3, 10: (i >> 6) % 3 };
  for (let amount = 0; amount <= 45; amount++) {
    const p = planPayout(amount, box, F);
    const exact = ways(amount, box);
    if (exact.length) {
      assert.equal(p.short, 0);
      assert.equal(notes(p.counts), Math.min(...exact.map(notes)), `${amount} ${JSON.stringify(box)}`);
    } else {
      assert.ok(p.short > 0 && ways(p.paid, box).length && !Array.from({ length: p.short - 1 }, (_, k) => ways(p.paid + k + 1, box).length).some(Boolean));
    }
    Object.entries(p.counts).forEach(([f, n]) => assert.ok(n <= box[f]));
  }
}

assert.deepEqual(payoutShort(37, planPayout(37, { 1: 1, 10: 4 }, F)), {
  title: '储蓄盒里的零钱凑不出 37 HTB',
  text: '现有零钱最多付 31 HTB，还差 6 HTB。请再拿 6 HTB 备用金（5 元 × 1 张、1 元 × 1 张）放进储蓄盒，登记后再办理。',
});
assert.equal(payoutShort(37, planPayout(37, { 1: 5, 10: 2 }, F)).text,
  '储蓄盒里只有 25 HTB，还差 12 HTB。请再拿 12 HTB 备用金（10 元 × 1 张、2 元 × 1 张）放进储蓄盒，登记后再办理。');
assert.deepEqual(addCash({ 1: 2, 10: -1 }, { 10: 2, 5: 1 }), { 1: 2, 10: 2, 5: 1 });
console.log('payout ok');

const { checkLine, countGroup } = await import('./cash.ts');
assert.equal(checkLine({ 1: 0, 5: 0 }, ''), '核对：平账。');
assert.equal(checkLine({ 2: -1, 5: 1 }, '学生多给了 1 张 5 元'), '核对：多 3 HTB（5 元多 1 张，2 元少 1 张）。原因：学生多给了 1 张 5 元。');
assert.equal(checkLine({ 1: 5, 5: -1 }, ' 找错了 '), '核对：面额不对（5 元少 1 张，1 元多 5 张）。原因：找错了。');
assert.equal(checkLine(null), '核对：强制下班，没有柜员实点，复核时重新点数。');
assert.deepEqual(countGroup('实点', { 1: 30, 2: 13, 5: 0, 10: 3 }), { label: '实点', counts: { 1: 30, 2: 13, 5: 0, 10: 3 }, amounts: { 1: 30, 2: 26, 5: 0, 10: 30 }, total: 86 });
console.log('check line ok');
