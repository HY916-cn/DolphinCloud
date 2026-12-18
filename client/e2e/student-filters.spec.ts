import { expect, test } from '@playwright/test';
import { resetData, signIn } from './helpers';

// The filters of the back-office student list (design system data.md「学生名单（后台）」): 年级 and 班级, tags or'ed within a
// kind and and'ed across kinds, stacked on the search; 清除条件 brings the whole list back.
test.describe.configure({ mode: 'serial' });
test.beforeAll(resetData);

const now = new Date();
const schoolYear = now.getFullYear() - (now.getMonth() < 8 ? 1 : 0); // promotion_date 09-01
const roster = (rows: (string | number)[][]) => ({
  name: '名册.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from('﻿' + [['学号', '姓名', '学部', '学届', '班号', '期初余额'], ...rows].map((r) => r.join(',')).join('\n')),
});

test('the student list is narrowed by grade, class and tags, stacked on the search', async ({ page }) => {
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  // Two graduated students (past their division's grades) and one more 四年级 student, besides the seeded three.
  await page.goto('/admin/students/import');
  await page.getByLabel('选择名册文件').setInputFiles(roster([
    ['20269301', '郑毕业', '小学部', schoolYear - 7, 2, 40],
    ['20269302', '钱毕业', '初中部', schoolYear - 4, 1, ''],
    ['20269303', '孙在读', '小学部', schoolYear - 3, 2, 15],
  ]));
  await page.getByRole('button', { name: '确认导入' }).click();
  await expect(page.locator('.dc-result-lead')).toHaveText('新开户 3 人（其中已毕业 2 人），更新 0 人');
  await page.getByRole('button', { name: '返回学生' }).click();

  const count = page.getByText(/^(共|找到) \d+ 名学生/);
  const rows = page.getByRole('list', { name: '学生' }).locator('.dc-list-link');
  const clear = page.locator('.dc-filter-actions').getByRole('button', { name: '清除条件' });
  await expect(count).toHaveText('共 6 名学生，4 人还未设置新密码');
  await expect(rows).toHaveCount(6);
  await expect(clear).toHaveCount(0);

  // 已毕业: only the graduated students, counted.
  const graduated = page.getByRole('button', { name: '已毕业', exact: true });
  await graduated.click();
  await expect(graduated).toHaveAttribute('aria-pressed', 'true');
  await expect(count).toHaveText('找到 2 名学生，共 6 名');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasNotText: '已毕业' })).toHaveCount(0);

  // Or within a kind, and across kinds.
  await page.getByRole('button', { name: '正常', exact: true }).click();
  await expect(count).toHaveText('找到 6 名学生，共 6 名');
  await page.getByRole('button', { name: '正常', exact: true }).click();
  await page.getByRole('button', { name: '余额为 0', exact: true }).click();
  await expect(count).toHaveText('找到 1 名学生，共 6 名');
  await expect(rows).toHaveText([/钱毕业/]);
  await page.getByRole('button', { name: '余额为 0', exact: true }).click();

  // Stacked on the search.
  const search = page.getByRole('searchbox', { name: '搜索学生' });
  await search.fill('郑');
  await expect(count).toHaveText('找到 1 名学生，共 6 名');
  await expect(rows).toHaveText([/郑毕业/]);
  await search.fill('张');
  await expect(page.locator('.dc-empty h3')).toHaveText('没有符合条件的学生');
  await expect(page.locator('.dc-empty p')).toHaveText('换个条件试试，或清除条件。');
  await page.locator('.dc-empty').getByRole('button', { name: '清除条件' }).click();
  await expect(search).toHaveValue('');
  await expect(graduated).toHaveAttribute('aria-pressed', 'false');
  await expect(count).toHaveText('共 6 名学生，4 人还未设置新密码');
  await expect(rows).toHaveCount(6);

  // 年级, then 班级; a graduated cohort; 班级 only for a grade.
  const grade = page.getByLabel(/^年级/);
  const klass = page.getByLabel(/^班级/);
  await expect(klass).toBeDisabled();
  await expect(grade.locator('option')).toHaveText(['全部', '小学部', '初中部', '三年级', '四年级', '八年级', `${schoolYear - 4} 届`, `${schoolYear - 7} 届`]);
  await grade.selectOption({ label: '四年级' });
  await expect(rows).toHaveText([/张小明/, /孙在读/]);
  await expect(klass).toBeEnabled();
  await expect(klass.locator('option')).toHaveText(['全部', '1 班', '2 班']);
  await klass.selectOption({ label: '2 班' });
  await expect(count).toHaveText('找到 1 名学生，共 6 名');
  await expect(rows).toHaveText([/孙在读/]);
  await grade.selectOption({ label: `${schoolYear - 7} 届` });
  await expect(klass).toBeDisabled();
  await expect(klass).toHaveValue('');
  await expect(rows).toHaveText([/郑毕业/]);
  await grade.selectOption({ label: '小学部' });
  await expect(count).toHaveText('找到 4 名学生，共 6 名');

  // 清除条件 clears 年级 too, and keeps 选择 on; any change of conditions drops what was picked.
  await page.getByRole('button', { name: '选择', exact: true }).click();
  const bar = page.getByRole('toolbar', { name: '批量操作' });
  await bar.locator('label.dc-check').click();
  await expect(bar).toContainText('已选 4 个');
  await clear.click();
  await expect(grade).toHaveValue('');
  await expect(count).toHaveText('共 6 名学生，4 人还未设置新密码');
  await expect(page.getByRole('button', { name: '选择', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(bar).toContainText('已选 0 个');
  await expect(clear).toHaveCount(0);

  // A batch acts only on who is picked among those listed.
  await graduated.click();
  await bar.locator('label.dc-check').click();
  await expect(bar).toContainText('已选 2 个');
  await bar.getByRole('button', { name: '恢复正常' }).click();
  await expect(page.getByRole('dialog')).toContainText('恢复正常 2 名学生？');
  await page.getByRole('dialog').getByRole('button', { name: '取消' }).click();
  await page.getByRole('button', { name: '有余额', exact: true }).click();
  await expect(bar).toContainText('已选 0 个');
});
