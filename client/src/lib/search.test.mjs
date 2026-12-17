import assert from 'node:assert/strict';
import { classOf, findScopes, indexRoster, searchRoster } from './search.ts';

const roster = indexRoster([
  { student_no: '20260001', name: '张小明', class_label: '四年级(1)班', cohort: 2023, class_no: 1 },
  { student_no: '20260002', name: '李思远', class_label: '四年级(2)班', cohort: 2023, class_no: 2 },
  { student_no: '20260013', name: '单明', class_label: null, cohort: 2019, class_no: 3 }, // graduated: no class
]);
const names = (q) => searchRoster(roster, q).map((s) => s.name);

assert.deepEqual(names('20260001'), ['张小明']);
assert.deepEqual(names('2026000'), ['张小明', '李思远']);
assert.deepEqual(names('小明'), ['张小明']);
assert.deepEqual(names('ZXM'), ['张小明']);
assert.deepEqual(names('zhangxiao'), ['张小明']);
assert.deepEqual(names('lisi'), ['李思远']);
assert.deepEqual(names('四年级2班'), ['李思远']);
assert.deepEqual(names('四年级（1）班'), ['张小明']);
assert.deepEqual(names('2019届'), ['单明']); // a student with no class is found by cohort
assert.deepEqual(names('3班'), []);
assert.deepEqual(names('shanming'), ['单明']); // surname reading
assert.deepEqual(names('s'), ['单明', '李思远']); // starts-with before contains
assert.deepEqual(names('  '), []);

const school = indexRoster([
  { student_no: '20260001', name: '张小明', class_label: '四年级(1)班', class_no: 1, division: 'primary', cohort: 2022 },
  { student_no: '20260002', name: '李思远', class_label: '四年级(1)班', class_no: 1, division: 'primary', cohort: 2022 },
  { student_no: '20260003', name: '王五', class_label: '七年级(1)班', class_no: 1, division: 'junior', cohort: 2025 },
]);
const scopes = (q) => findScopes(school, q).map((s) => `${s.kind}:${s.label}:${s.note}`);
assert.deepEqual(scopes('四年级1班'), ['class:四年级(1)班:2 人', 'student:张小明:四年级(1)班 · 学号 20260001', 'student:李思远:四年级(1)班 · 学号 20260002']);
assert.deepEqual(scopes('1班').slice(0, 2), ['class:四年级(1)班:2 人', 'class:七年级(1)班:1 人']);
assert.deepEqual(scopes('初中'), ['division:初中部:1 人']);
assert.deepEqual(scopes('zxm'), ['student:张小明:四年级(1)班 · 学号 20260001']);
assert.deepEqual(scopes(' '), []);
// A graduated student's note is the cohort alone (design system data.md「已毕业学生」).
assert.deepEqual(findScopes(indexRoster([{ student_no: '20190001', name: '周七', class_label: null, class_no: 2, division: 'primary', cohort: 2019 }]), 'zq')
  .map((s) => s.note), ['2019 届 · 学号 20190001']);
assert.equal(classOf({ class_label: '四年级(1)班', cohort: 2023 }), '四年级(1)班');
assert.equal(classOf({ class_label: null, cohort: 2019 }), '2019 届');
console.log('search ok');
