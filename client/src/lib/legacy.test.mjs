// node src/lib/legacy.test.mjs — 旧台账明细 (design system data.md「旧台账明细」): dates, totals, the sheet's text and each line.
import assert from 'node:assert/strict';
const { hasOpening, legacyDate, legacyText, legacyTotals, legacyTxn } = await import('./legacy.ts');

const NOW = new Date('2026-12-18T04:00:00Z');
const line = (source_row, occurred_on, kind, amount, handler = null, book_no = '3') => ({ source_row, occurred_on, kind, amount, handler, book_no });

// 10月9日 in the current year (Asia/Shanghai), with the year before it.
assert.equal(legacyDate('2026-10-09', NOW), '10月9日');
assert.equal(legacyDate('2018-10-09', NOW), '2018年10月9日');
assert.equal(legacyDate('2026-01-01', new Date('2026-12-31T16:30:00Z')), '2026年1月1日'); // already 2027 in Shanghai

const opening = [line(5, '2018-10-09', 'deposit', 1340), line(6, '2019-03-01', 'withdraw', 1206, '王老师'), line(9, '2026-10-09', 'deposit', 6)];
assert.deepEqual(legacyTotals(opening), { count: 3, saved: 1346, taken: 1206, net: 140 });
assert.equal(hasOpening(opening), true);
assert.equal(legacyText(opening), '共 3 笔，存入 +1,346 HTB，取出 −1,206 HTB，合计等于期初金额，不另计入余额。');
assert.equal(legacyText([line(1, '2018-10-09', 'deposit', 134)]), '共 1 笔，存入 +134 HTB，合计等于期初金额，不另计入余额。');

// Without an 期初 the lines net to 0.
const none = [line(1, '2020-09-01', 'deposit', 10), line(2, '2021-01-05', 'withdraw', 10)];
assert.equal(hasOpening(none), false);
assert.equal(legacyText(none), '共 2 笔，存入 +10 HTB，取出 −10 HTB，合计 0 HTB，不计入余额。');

// Each line: icon, colour, title, the day with the handler, the signed amount and its word; no balance after it.
assert.deepEqual(legacyTxn(opening[0], NOW), {
  key: 'legacy-5', icon: 'deposit', kind: 'dc-kind-save', title: '存款 · 旧台账', time: '2018年10月9日', amount: 1340, paid: 1340, note: '存入',
});
assert.deepEqual(legacyTxn(opening[1], NOW), {
  key: 'legacy-6', icon: 'withdraw', kind: 'dc-kind-withdraw', title: '取款 · 旧台账', time: '2019年3月1日 · 经办人 王老师', amount: -1206, paid: 1206, note: '取出',
});
assert.equal(legacyTxn(opening[2], NOW).time, '10月9日');
assert.equal('after' in legacyTxn(opening[0], NOW), false);

console.log('legacy ok');
