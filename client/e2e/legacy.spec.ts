import { expect, test, type Page } from '@playwright/test';
import { resetData, signIn, sql } from './helpers';

// 旧台账明细 (design system data.md「旧台账明细」, PHASE-2.md §14.2) on the seed data (supabase/seed.sql) and lines imported
// as dolphin import-history does: 张小明 (20260001) has an opening balance of 120, which three lines add up to; 王小雨
// (20260003) has none and two lines netting to 0.
const OPENING_DAY = () => sql(`select app_private.cn_date(created_at) - 1 from public.txns where student_no = '20260001' and type = 'opening'`);
const md = (day: string) => {
  const [y, m, d] = day.split('-');
  return `${y === String(new Date().getFullYear()) ? '' : `${y}年`}${Number(m)}月${Number(d)}日`;
};
let recent = '';
test.use({ serviceWorkers: 'block' }); // page.route sees every request of the page

test.beforeAll(() => {
  resetData();
  recent = OPENING_DAY();
  const rows = [
    { source_row: 5, student_no: '20260001', kind: 'deposit', date: '2018-10-09', amount: 134, handler: null, book_no: '3' },
    { source_row: 6, student_no: '20260001', kind: 'withdraw', date: '2019-03-01', amount: 20, handler: '王老师', book_no: '3' },
    { source_row: 7, student_no: '20260001', kind: 'deposit', date: recent, amount: 6, handler: '王老师', book_no: '4' },
    { source_row: 8, student_no: '20260003', kind: 'deposit', date: '2020-09-01', amount: 10, handler: null, book_no: '5' },
    { source_row: 9, student_no: '20260003', kind: 'withdraw', date: '2021-01-05', amount: 10, handler: null, book_no: '5' },
  ];
  sql(`select app_private.import_history($j$${JSON.stringify(rows)}$j$::jsonb);
       update public.profiles set must_change_password = false where login_id = '20260003'`);
});

const RPC = '**/rest/v1/rpc/legacy_entries_of';
const sheet = (page: Page) => page.locator('.dc-sheet');

// The sheet of 张小明's three lines: the totals, each line's day, handler and signed amount, no balance after it.
async function checkOpeningSheet(page: Page) {
  await expect(sheet(page).locator('.dc-sheet-title')).toHaveText('旧台账明细');
  await expect(sheet(page).locator('.dc-sheet-text')).toHaveText('共 3 笔，存入 +140 HTB，取出 −20 HTB，合计等于期初金额，不另计入余额。');
  const rows = sheet(page).locator('.dc-txn');
  await expect(rows.locator('.dc-txn-title')).toHaveText(['存款 · 旧台账', '取款 · 旧台账', '存款 · 旧台账']);
  await expect(rows.locator('.dc-txn-time')).toHaveText(['2018年10月9日', '2019年3月1日 · 经办人 王老师', `${md(recent)} · 经办人 王老师`]);
  await expect(rows.locator('.dc-txn-amount')).toHaveText(['+134存入', '−20取出', '+6存入']);
  await expect(sheet(page).getByRole('button')).toHaveText(['关闭']);
}

test('a student with an opening balance opens its lines under it; a failed read leaves the ledger as it is, and 重试 reads again', async ({ page }) => {
  await signIn(page, '学生', '20260001');
  await expect(page).toHaveURL(/\/student/);
  // Lines that cannot be read show no way in, and the ledger shows as it is.
  await page.route(RPC, (route) => route.abort());
  await page.goto('/student/txns');
  const panel = page.getByRole('tabpanel');
  await expect(panel.locator('.dc-txn').first()).toBeVisible();
  await expect(panel.locator('.dc-txn', { hasText: '期初余额' })).toBeVisible();
  await page.waitForTimeout(1500); // the read and its one retry have failed
  await expect(page.getByRole('button', { name: /旧台账明细/ })).toHaveCount(0);
  await page.unroute(RPC);

  await page.reload();
  const opening = panel.locator('.dc-txn', { hasText: '期初余额' });
  await opening.getByRole('button', { name: '旧台账明细 3 笔' }).click();
  await checkOpeningSheet(page);
  await expect(page.locator('.dc-notice', { hasText: '迁入前纸质台账的记录' })).toHaveCount(0);
  await sheet(page).getByRole('button', { name: '关闭' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(opening.getByRole('button', { name: '旧台账明细 3 笔' })).toBeFocused();

  // The sheet reads again on opening: when that fails, a danger notice with 重试.
  await page.route(RPC, (route) => route.abort());
  await opening.getByRole('button', { name: '旧台账明细 3 笔' }).click();
  const failed = sheet(page).getByRole('alert');
  await expect(failed).toContainText('暂时无法读取旧台账明细');
  await expect(failed).toContainText('请检查网络后重试。');
  await page.unroute(RPC);
  await failed.getByRole('button', { name: '重试' }).click();
  await expect(sheet(page).locator('.dc-txn')).toHaveCount(3);
  await expect(sheet(page).getByRole('alert')).toHaveCount(0);
});

test('a student without an opening balance opens the lines from a notice above the ledger', async ({ page }) => {
  await signIn(page, '学生', '20260003');
  await expect(page).toHaveURL(/\/student/);
  await page.goto('/student/txns');
  const notice = page.locator('.dc-notice', { hasText: '旧台账明细 2 笔' });
  await expect(notice).toContainText('迁入前纸质台账的记录，不计入余额。');
  await notice.getByRole('button', { name: '查看' }).click();
  await expect(sheet(page).locator('.dc-sheet-text')).toHaveText('共 2 笔，存入 +10 HTB，取出 −10 HTB，合计 0 HTB，不计入余额。');
  await expect(sheet(page).locator('.dc-txn-time')).toHaveText(['2020年9月1日', '2021年1月5日']);
});

test('the 存折 opens the lines from the heading of the page printing the opening balance, in a sheet, and does not scroll', async ({ page }) => {
  await page.goto('/book');
  const cover = page.getByRole('form', { name: '打开存折' });
  await cover.getByPlaceholder('学号').fill('20260001');
  await cover.getByPlaceholder('密码').fill('a12345678');
  await cover.getByRole('button', { name: '打开存折' }).click();
  await page.getByRole('navigation', { name: '存折栏目' }).getByRole('link', { name: '明细' }).click();
  const lines = page.getByRole('region', { name: '交易明细' });
  const next = page.getByRole('button', { name: '下一页' });
  await expect(page.getByRole('region', { name: /\d+月收支/ })).toBeVisible();
  for (let i = 0; i < 3 && !(await lines.isVisible()); i++) {
    await next.click(); await page.waitForTimeout(900);
  }
  const entry = lines.locator('.dc-pb-head').getByRole('button', { name: '旧台账明细 3 笔' });
  await entry.click();
  await checkOpeningSheet(page);
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight <= innerHeight)).toBe(true);
  expect(await lines.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await sheet(page).getByRole('button', { name: '关闭' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(entry).toBeFocused();
});

test('the back office’s student page opens the lines under the opening balance for the bank admin', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'the back office is laid out for computers');
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/students/20260001');
  const recentTxns = page.locator('section', { has: page.getByRole('heading', { name: '最近交易' }) });
  await recentTxns.locator('.dc-txn', { hasText: '期初余额' }).getByRole('button', { name: '旧台账明细 3 笔' }).click();
  await checkOpeningSheet(page);
  await sheet(page).getByRole('button', { name: '关闭' }).click();
  await expect(sheet(page)).toHaveCount(0);
});

test('运维员 sees no 旧台账明细 on the back office’s student page', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'the back office is laid out for computers');
  await signIn(page, '工作人员', 'ops01');
  await expect(page).toHaveURL(/\/admin/);
  await page.goto('/admin/students/20260001');
  await expect(page.locator('.dc-person-name')).toContainText('张小明');
  await expect(page.getByText(/旧台账明细/)).toHaveCount(0);
});
