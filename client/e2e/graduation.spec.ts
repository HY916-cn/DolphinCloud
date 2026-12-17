import { expect, test } from '@playwright/test';
import { resetData, signIn } from './helpers';

// Graduated students and next school year's (design system data.md「名册导入（后台）」「已毕业学生」): a cohort more than a year from
// enrolling stops the import; next school year's is imported with a hint and shown with its cohort alone until promotion_date;
// one past its division's grades is imported as graduated, counted in the result, and shown with its cohort alone.
test.describe.configure({ mode: 'serial' });
test.beforeAll(resetData);

const now = new Date();
const schoolYear = now.getFullYear() - (now.getMonth() < 8 ? 1 : 0); // promotion_date 09-01
const past = schoolYear - 7; // 小学部 八年级: past 六年级
const roster = (rows: (string | number)[][]) => ({
  name: '名册.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from('﻿' + [['学号', '姓名', '学部', '学届', '班号', '期初余额'], ...rows].map((r) => r.join(',')).join('\n')),
});

test('a graduated student is imported, counted and listed with the cohort alone', async ({ page }) => {
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/students/import');
  await page.getByLabel('选择名册文件').setInputFiles(roster([['20269101', '郑毕业', '小学部', schoolYear + 2, 1, '']]));
  await expect(page.getByRole('list', { name: '需要修改的地方' })).toHaveText(`第 2 行：${schoolYear + 2} 届尚未入学，请核对学届。`);
  await page.getByRole('button', { name: '重新选择文件' }).click();

  await page.getByLabel('选择名册文件').setInputFiles(roster([
    ['20269101', '郑毕业', '小学部', past, 2, 40],
    ['20269102', '冯在读', '小学部', schoolYear - 3, 1, ''],
  ]));
  await expect(page.locator('.dc-notice')).toHaveText(`第 2 行：${past} 届已超出小学部的年级，将作为已毕业学生导入。`);
  await page.getByRole('button', { name: '确认导入' }).click();
  await expect(page.locator('.dc-result-lead')).toHaveText('新开户 2 人（其中已毕业 1 人），更新 0 人');

  await page.getByRole('button', { name: '返回学生' }).click();
  await page.getByRole('searchbox', { name: '搜索学生' }).fill('20269101');
  const row = page.getByRole('list', { name: '学生' }).locator('.dc-list-link', { hasText: '郑毕业' });
  await expect(row).toContainText('已毕业');
  await expect(row.locator('.dc-top-sub')).toHaveText(`${past} 届 · 学号 20269101 · 余额 40 HTB`);

  // Past the grades: only stays graduated.
  await row.click();
  await expect(page.locator('.dc-person-meta')).toHaveText(`${past} 届 · 学号 20269101`);
  await expect(page.getByText('已超出本学部年级，只能保持毕业。')).toBeVisible();
  await expect(page.getByRole('button', { name: '恢复为在读' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '冻结账户' })).toHaveCount(0);
});

test('next school year\'s new students are imported and listed with the cohort alone', async ({ page }) => {
  const next = schoolYear + 1;
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/students/import');
  await page.getByLabel('选择名册文件').setInputFiles(roster([
    ['20269201', '陈新生', '小学部', next, 1, ''],
    ['20269202', '褚新生', '初中部', next, 2, 30],
  ]));
  await expect(page.locator('.dc-notice')).toHaveText([
    `第 2 行：${next} 届将于 9月1日 升入一年级。`,
    `第 3 行：${next} 届将于 9月1日 升入七年级。`,
  ]);
  await page.getByRole('button', { name: '确认导入' }).click();
  await expect(page.locator('.dc-result-lead')).toHaveText('新开户 2 人，更新 0 人');

  await page.getByRole('button', { name: '返回学生' }).click();
  await page.getByRole('searchbox', { name: '搜索学生' }).fill('新生');
  const list = page.getByRole('list', { name: '学生' });
  const row = list.locator('.dc-list-link', { hasText: '褚新生' });
  await expect(row.locator('.dc-top-sub')).toHaveText(`${next} 届 · 学号 20269202 · 余额 30 HTB`);
  await expect(list.locator('.dc-list-link', { hasText: '陈新生' }).locator('.dc-top-sub')).toHaveText(`${next} 届 · 学号 20269201 · 余额 0 HTB`);
  await expect(row).not.toContainText('已毕业');

  // In school (normal), not past the grades: the usual status actions.
  await row.click();
  await expect(page.locator('.dc-person-meta')).toHaveText(`${next} 届 · 学号 20269202`);
  await expect(page.getByText('已超出本学部年级，只能保持毕业。')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '冻结账户' })).toBeVisible();
  await expect(page.getByRole('button', { name: '标记毕业' })).toBeVisible();
});
