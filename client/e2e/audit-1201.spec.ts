import { expect, test } from '@playwright/test';
import { confirmIn, resetData, signIn } from './helpers';

// The front-end cases of the 2026-12-01 audit (docs/audit/audit-2026-12-01.md #14–#18): a pickup code refused for
// space keeps the files uploaded, a page that throws shows 页面出错了 inside the shell, each tab keeps its own account,
// a deposit neither the server nor the device took is said so, and a roster too big or too long is not read.
test.describe.configure({ mode: 'serial' });
test.beforeAll(resetData);
test.use({ serviceWorkers: 'block' }); // page.route sees every request of the page

test('#15: a page that throws while rendering shows 页面出错了 in the content area; the navigation stays', async ({ page }) => {
  // Net values without the days a product is missing: the page reads them while rendering and throws.
  await page.route('**/rest/v1/rpc/wealth_overview', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"products":[{"key":"x","name":"X"}]}' }));
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/wealth');
  const empty = page.locator('.dc-empty', { hasText: '页面出错了' });
  await expect(empty).toContainText('请重新加载。没有提交的内容需要重新填写。');
  await expect(empty.getByRole('button', { name: '重新加载' })).toHaveClass(/dc-btn-primary/);
  await expect(page.locator('.dc-nav').getByRole('navigation', { name: '主导航' })).toBeVisible();
  // 重新加载 reloads this page; the net values read now, it shows again.
  await page.unroute('**/rest/v1/rpc/wealth_overview');
  await empty.getByRole('button', { name: '重新加载' }).click();
  await expect(page.locator('.dc-empty', { hasText: '页面出错了' })).toHaveCount(0);
  await expect(page.locator('h1.dc-top-title')).toContainText('理财');
  // Another page from the navigation is drawn as usual.
  await page.route('**/rest/v1/rpc/wealth_overview', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"products":[{"key":"x","name":"X"}]}' }));
  await page.goto('/admin/wealth');
  await expect(page.locator('.dc-empty', { hasText: '页面出错了' })).toBeVisible();
  await page.locator('.dc-nav').getByRole('link', { name: '总览' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.locator('.dc-empty', { hasText: '页面出错了' })).toHaveCount(0);
});

test('#18: a roster over 5 MB is not read, and one over 5,000 rows is not checked', async ({ page }) => {
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/students/import');
  const head = '学号,姓名,学部,学届,班号,期初余额';
  await page.getByLabel('选择名册文件').setInputFiles({ name: '校务表.csv', mimeType: 'text/csv', buffer: Buffer.alloc(Math.round(5.5 * 1_048_576), 'a') });
  const notice = page.locator('.dc-notice-danger');
  await expect(notice).toContainText('文件太大');
  await expect(notice).toContainText('这个文件有 5.5 MB，名册不能超过 5 MB。请确认选的是名册。');

  const rows = Array.from({ length: 5_001 }, (_, i) => `${30000001 + i},新生${i + 1},小学部,2023,1,`);
  await page.getByLabel('选择名册文件').setInputFiles({ name: '名册.csv', mimeType: 'text/csv', buffer: Buffer.from(['﻿' + head, ...rows].join('\n')) });
  await expect(notice).toContainText('行数太多');
  await expect(notice).toContainText('这份名册有 5,001 行，一次至多 5,000 行，请分几次导入。');

  // 5,000 rows are checked as usual.
  await page.getByLabel('选择名册文件').setInputFiles({ name: '名册.csv', mimeType: 'text/csv', buffer: Buffer.from(['﻿' + head, ...rows.slice(1)].join('\n')) });
  await expect(page.locator('.dc-actions-total')).toContainText('5000');
});

test('#16: each tab keeps its own account; signed out in another tab, it goes back to 切换账号', async ({ page, context }) => {
  const name = (p: typeof page) => p.locator('.dc-person-name');
  // 张小明 signs in, saved on this device; a new tab opens with the account signed in last.
  await signIn(page, '学生', '20260001', '/login?add=1', undefined, true);
  await expect(page).toHaveURL(/\/student$/);
  const other = await context.newPage();
  await other.goto('/student/me');
  await expect(name(other)).toHaveText('张小明');

  // 李思远 signs in in the other tab: this tab stays 张小明, after a reload too, and the other stays 李思远.
  await signIn(other, '学生', '20260002', '/login?add=1');
  await expect(other).toHaveURL(/\/student$/);
  await page.goto('/student/me');
  await expect(name(page)).toHaveText('张小明');
  await page.reload();
  await expect(name(page)).toHaveText('张小明');
  await other.goto('/student/me');
  await expect(name(other)).toHaveText('李思远');

  // The other tab switches to 张小明 and signs it out: this tab goes back to 切换账号 and says why.
  await other.goto('/login?switch=1');
  await other.getByRole('list', { name: '本机账号' }).locator('.dc-list-link', { hasText: '张小明' }).click();
  await confirmIn(other, '是，切换');
  await expect(other).toHaveURL(/\/student$/);
  await other.goto('/student/me');
  await other.locator('.dc-list-link', { hasText: '退出账号' }).click();
  await confirmIn(other, '退出登录');
  await expect(other).toHaveURL(/\/login$/);
  const toast = page.locator('.dc-toast', { hasText: '这个账号已在其他页面退出' });
  await expect(toast).toHaveClass('dc-toast');
  await expect(toast.locator('svg')).toHaveAttribute('data-icon', 'logout');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.dc-login-title')).toHaveText('切换账号');
  await expect(page.getByRole('list', { name: '本机账号' })).not.toContainText('张小明');
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
});

test('#14: STORAGE_FULL when the code is asked for keeps the files uploaded; 再生成取件码 asks again without uploading', async ({ page }) => {
  let refused = false;
  await page.route('**/rest/v1/rpc/finish_transfer', (route) => {
    if (refused) return route.continue();
    refused = true;
    return route.fulfill({ status: 400, contentType: 'application/json', body: '{"code":"P0001","message":"STORAGE_FULL","details":"{}","hint":null}' });
  });
  let puts = 0;
  page.on('request', (r) => { if (r.method() === 'PUT') puts++; });
  await page.goto('/transfer');
  await page.locator('input[type="file"]').setInputFiles([{ name: '报告.txt', mimeType: 'text/plain', buffer: Buffer.from('海豚银行 12 月报表') }]);
  await page.getByRole('button', { name: '上传 1 个文件' }).click();
  const notice = page.locator('.dc-notice-danger');
  await expect(notice).toContainText('存储空间已满');
  await expect(notice).toContainText('存储空间已满，请过几天再试。');
  await expect(page.getByRole('list', { name: '要发送的文件' }).locator('.dc-tag-success')).toHaveText('已上传');
  expect(puts).toBe(1);
  await page.getByRole('button', { name: '再生成取件码' }).click();
  await expect(page.locator('.dc-pickup-code')).toHaveText(/^\d{4}$/);
  expect(puts).toBe(1);
});

test('#17: a deposit that times out and cannot be kept on the device keeps its sheet open, says so, and gives no receipt', async ({ page }) => {
  await signIn(page, '工作人员', 'teller01');
  await expect(page).toHaveURL(/\/counter$/);
  await expect(page.getByRole('searchbox', { name: '搜索学生' })).toBeVisible(); // on duty
  await page.waitForLoadState('networkidle'); // the roster is kept before the device's storage fails
  await page.route('**/rest/v1/rpc/deposit', (route) => route.abort('failed'));
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    (window as unknown as { put: typeof put }).put = put;
    IDBObjectStore.prototype.put = () => { throw new DOMException('test', 'QuotaExceededError'); };
  });
  await page.getByRole('searchbox', { name: '搜索学生' }).fill('20260002');
  await page.locator('.dc-list-link', { hasText: '李思远' }).click();
  await page.getByLabel('增加一张 5 元').click();
  await page.getByRole('button', { name: '确认存款 5 HTB' }).click();
  await confirmIn(page, '确认存款');
  const sheet = page.locator('.dc-sheet');
  await expect(sheet.locator('.dc-notice-danger')).toContainText('这笔存款没有登记');
  await expect(sheet.locator('.dc-notice-danger')).toContainText('网络超时，这台设备也存不下离线存款。现金先不要放进储蓄盒，请检查网络后重试。');
  await expect(sheet.getByRole('button', { name: '重试' })).toBeVisible();
  const receipt = page.locator('aside[aria-label="办理单"]');
  await expect(receipt).not.toContainText('离线登记');
  await expect(receipt).toContainText('5 元 × 1 张'); // the counts are kept

  // The network and the storage back, 重试 takes it (online, or registered on the device if it still counts as offline).
  await page.evaluate(() => { IDBObjectStore.prototype.put = (window as unknown as { put: typeof IDBObjectStore.prototype.put }).put; });
  await page.unroute('**/rest/v1/rpc/deposit');
  await sheet.getByRole('button', { name: '重试' }).click();
  await expect(page.locator('.dc-sheet')).toHaveCount(0);
  await expect(receipt.getByRole('button', { name: '结束办理 1 笔' })).toBeVisible();
});
