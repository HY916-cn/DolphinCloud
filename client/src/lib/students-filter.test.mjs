import assert from 'node:assert/strict';
import { classOptions, filtering, filterStudents, gradeOptions, NO_STUDENT_FILTER } from './students-filter.ts';

// 2026 school year: cohort 2023 小学部 is 四年级, 2025 初中部 is 八年级 (as lib/roster.ts gradeOf).
const grade = (s) => 2026 - s.cohort + (s.division === 'junior' ? 7 : 1);
const s = (no, division, cohort, class_no, status, balance, waiting = false, label = `x(${class_no})班`) =>
  ({ student_no: no, division, cohort, class_no, class_label: status === 'graduated' || cohort > 2026 ? null : label, status,
    accounts: balance == null ? null : { balance }, profiles: { must_change_password: waiting } });
const rows = [
  s('a', 'primary', 2023, 1, 'normal', 10, true),
  s('b', 'primary', 2023, 2, 'frozen', 0),
  s('c', 'primary', 2025, 1, 'normal', 0, true),
  s('d', 'junior', 2025, 3, 'normal', 5),
  s('e', 'primary', 2019, 1, 'graduated', 40),
  s('f', 'junior', 2017, 2, 'graduated', 0),
  s('g', 'primary', 2027, 1, 'normal', 0, true), // enrolls next school year: no class yet
];
const nos = (f) => filterStudents(rows, { ...NO_STUDENT_FILTER, ...f }, grade).map((r) => r.student_no).join('');

assert.equal(nos({}), 'abcdefg');
// Tags of one kind: or.
assert.equal(nos({ tags: ['frozen'] }), 'b');
assert.equal(nos({ tags: ['frozen', 'graduated'] }), 'bef');
assert.equal(nos({ tags: ['balance', 'zero'] }), 'abcdefg');
// Kinds: and.
assert.equal(nos({ tags: ['graduated', 'balance'] }), 'e');
assert.equal(nos({ tags: ['normal', 'waiting', 'zero'] }), 'cg');
assert.equal(nos({ tags: ['normal', 'frozen', 'waiting'] }), 'acg');
// 学部, grade, cohort and class.
assert.equal(nos({ grade: 'junior' }), 'df');
assert.equal(nos({ grade: 'g4' }), 'ab');
assert.equal(nos({ grade: 'g4', classNo: '2' }), 'b');
assert.equal(nos({ grade: 'g8' }), 'd');
assert.equal(nos({ grade: 'c2019' }), 'e');
assert.equal(nos({ grade: 'c2027' }), 'g');
assert.equal(nos({ grade: 'primary', tags: ['balance'] }), 'ae');

// Unread balances match neither balance tag.
const unread = rows.map((r) => ({ ...r, accounts: null }));
assert.equal(filterStudents(unread, { ...NO_STUDENT_FILTER, tags: ['zero'] }, grade).length, 0);
assert.equal(filterStudents(unread, { ...NO_STUDENT_FILTER, tags: ['balance'] }, grade).length, 0);

// Options: only who is on the list; grades lowest first, cohorts with no class newest first.
assert.deepEqual(gradeOptions(rows, grade), [
  ['', '全部'], ['primary', '小学部'], ['junior', '初中部'], ['g2', '二年级'], ['g4', '四年级'], ['g8', '八年级'],
  ['c2027', '2027 届'], ['c2019', '2019 届'], ['c2017', '2017 届'],
]);
assert.deepEqual(gradeOptions(rows.filter((r) => r.division === 'primary'), grade).map(([k]) => k), ['', 'primary', 'g2', 'g4', 'c2027', 'c2019']);
// Grades are left out until they can be worked out.
assert.deepEqual(gradeOptions(rows, () => null).map(([k]) => k), ['', 'primary', 'junior', 'c2027', 'c2019', 'c2017']);
assert.deepEqual(classOptions(rows, 'g4', grade), [['', '全部'], ['1', '1 班'], ['2', '2 班']]);
assert.deepEqual(classOptions(rows, 'c2019', grade), [['', '全部']]);
assert.deepEqual(classOptions(rows, '', grade), [['', '全部']]);

assert.equal(filtering('', NO_STUDENT_FILTER), false);
assert.equal(filtering('  ', NO_STUDENT_FILTER), false);
assert.equal(filtering('张', NO_STUDENT_FILTER), true);
assert.equal(filtering('', { ...NO_STUDENT_FILTER, grade: 'g4' }), true);
assert.equal(filtering('', { ...NO_STUDENT_FILTER, tags: ['waiting'] }), true);
