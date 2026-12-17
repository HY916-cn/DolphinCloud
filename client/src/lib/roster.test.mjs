// node src/lib/roster.test.mjs — the roster template checks (PHASE-1.md §6.5).
import assert from 'node:assert/strict';
const { checkRoster, gradeOf, MAX_ROSTER_BYTES, MAX_ROSTER_ROWS, pastGrades, rosterRows } = await import('./roster.ts');

const on = new Date('2026-10-29T04:00:00Z'); // school year 2026, promotion on 09-01
assert.equal(gradeOf('primary', 2023, '09-01', on), 4);
assert.equal(gradeOf('junior', 2026, '09-01', on), 7);
assert.equal(gradeOf('primary', 2023, '09-01', new Date('2026-08-31T04:00:00Z')), 3);

const head = ['学号', '姓名', '学部', '学届', '班号', '期初余额'];
const ok = checkRoster([head, [20260101, ' 赵一 ', '小学部', 2023, 1, 30], ['20260102', '钱二', '初中部', '2025', '2', ''], []], '09-01', on);
assert.deepEqual(ok.problems, []);
assert.deepEqual(ok.rows, [
  { student_no: '20260101', name: '赵一', division: 'primary', cohort: 2023, class_no: 1, opening_balance: 30 },
  { student_no: '20260102', name: '钱二', division: 'junior', cohort: 2025, class_no: 2, opening_balance: null },
]);

const bad = checkRoster([head,
  ['1', '', '高中部', 2023, 1, -5],
  ['1', '孙三', '小学部', 2015, 100, 1.5],
  ['a b', '李四', '初中部', 2023, 3, '']], '09-01', on);
assert.deepEqual(bad.problems.map((p) => p.row), [2, 2, 2, 3, 3, 3, 4]);
assert.match(bad.problems[3].text, /与第 2 行重复/);
assert.equal(bad.problems[4].text, '班号请填写 1–99 的整数。', 'a cohort past the grades is no problem');
assert.equal(bad.rows.length, 0);

// Cohorts by the grade on the day: next school year's is imported with a hint, a later one stops the import; past the
// grades is imported as graduated, with a hint.
const cohorts = checkRoster([head, ['20260101', '赵一', '小学部', 2028, 1, ''], ['20260102', '钱二', '初中部', 2028, 1, ''],
  ['20260103', '孙三', '小学部', 2018, 1, 50], ['20260104', '李四', '初中部', 2023, 1, ''], ['20260105', '周五', '小学部', 2021, 1, ''],
  ['20260106', '吴六', '小学部', 2027, 1, ''], ['20260107', '郑七', '初中部', 2027, 2, 20]], '09-01', on);
assert.deepEqual(cohorts.problems, [{ row: 2, text: '2028 届尚未入学，请核对学届。' }, { row: 3, text: '2028 届尚未入学，请核对学届。' }]);
assert.deepEqual(cohorts.hints, [
  { row: 4, text: '2018 届已超出小学部的年级，将作为已毕业学生导入。' },
  { row: 5, text: '2023 届已超出初中部的年级，将作为已毕业学生导入。' },
  { row: 7, text: '2027 届将于 9月1日 升入一年级。' },
  { row: 8, text: '2027 届将于 9月1日 升入七年级。' },
]);
assert.deepEqual(cohorts.rows.map((r) => r.student_no), ['20260103', '20260104', '20260105', '20260106', '20260107']);
// The day is the promotion date without leading zeros; before it, this school year's new cohort is next year's.
assert.deepEqual(checkRoster([head, ['1', '赵一', '小学部', 2026, 1, '']], '08-25', new Date('2026-08-20T04:00:00Z')).hints,
  [{ row: 2, text: '2026 届将于 8月25日 升入一年级。' }]);
assert.equal(pastGrades('primary', 2027, '09-01', on), false);
assert.equal(pastGrades('junior', 2027, '09-01', on), false);
assert.equal(pastGrades('primary', 2020, '09-01', on), true);
assert.equal(pastGrades('primary', 2021, '09-01', on), false);
assert.equal(pastGrades('junior', 2024, '09-01', on), false);
assert.equal(pastGrades('junior', 2024, '09-01', new Date('2027-09-01T04:00:00Z')), true);

assert.match(checkRoster([['学号', '姓名']], '09-01', on).problems[0].text, /表头缺少「学部」「学届」「班号」「期初余额」/);
assert.deepEqual(ok.hints, []);

// 学号 as the sheet shows it; a cell Excel keeps as a date or a formatted number is a problem (design system data.md).
const shownAs = (rows) => [head, ...rows];
const typed = checkRoster(
  [head, [1234, '赵一', '小学部', 2023, 1, ''], [new Date('2025-12-31T16:00:00Z'), '钱二', '小学部', 2023, 1, ''], [20260103, '孙三', '小学部', 2023, 1, '']],
  '09-01', on,
  shownAs([['001234', '赵一', '小学部', '2023', '1', ''], ['2026/1/1', '钱二', '小学部', '2023', '1', ''], ['20260103', '孙三', '小学部', '2023', '1', '']]));
assert.deepEqual(typed.problems, [
  { row: 2, text: '学号单元格是数字或日期格式，可能已被 Excel 改过。请把学号列设为文本，重新填写后再导出。' },
  { row: 3, text: '学号单元格是数字或日期格式，可能已被 Excel 改过。请把学号列设为文本，重新填写后再导出。' },
]);
assert.deepEqual(typed.rows.map((r) => r.student_no), ['20260103'], 'a plain number shown as its digits reads as those digits');

// A 纯数字 学号 shorter than every other: a hint, not a problem; the row is imported as written.
const short = checkRoster([head, ['20260101', '赵一', '小学部', 2023, 1, ''], [123, '钱二', '小学部', 2023, 1, ''], ['20260103', '孙三', '小学部', 2023, 1, '']], '09-01', on);
assert.deepEqual(short.problems, []);
assert.deepEqual(short.hints, [{ row: 3, text: '学号 123 比其他学号短，可能丢了前面的 0。' }]);
assert.equal(short.rows.length, 3);
// Not for letters, one of several that short, or a roster of one.
assert.deepEqual(checkRoster([head, ['20260101', '赵一', '小学部', 2023, 1, ''], ['A12', '钱二', '小学部', 2023, 1, '']], '09-01', on).hints, []);
assert.deepEqual(checkRoster([head, ['20260101', '赵一', '小学部', 2023, 1, ''], ['123', '钱二', '小学部', 2023, 1, ''], ['124', '孙三', '小学部', 2023, 1, '']], '09-01', on).hints, []);
assert.deepEqual(checkRoster([head, ['123', '钱二', '小学部', 2023, 1, '']], '09-01', on).hints, []);
// The limits, and the students a table read from a file holds: blank rows do not count, rows not read do.
assert.equal(MAX_ROSTER_BYTES, 5_242_880);
assert.equal(MAX_ROSTER_ROWS, 5_000);
assert.equal(rosterRows([head, ['1', '赵一'], [], ['', ' '], ['2', '钱二']]), 2);
assert.equal(rosterRows([head]), 0);
assert.equal(rosterRows([head, ['1'], ['2']], 8_231), 8_230);
console.log('roster ok');
