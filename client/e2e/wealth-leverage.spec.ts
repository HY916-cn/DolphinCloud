import { expect, test, type Page } from '@playwright/test';
import { confirmIn, resetData, signIn, sql } from './helpers';

// 理财杠杆 (PHASE-2.md §10.10, design system Invest and Slider) on the seed data (supabase/seed.sql): 张小明 (20260001)
// has 108 HTB, no loan and a score that may borrow; 黄金 gets today's net value 1.0565. teller01 buys 黄金 100 HTB at
// 10 倍 with the slider dragged and keyed, the holding is dated back to show 卖出 with its interest, then brought to 0
// and liquidated by the system: 已平仓 at the counter, for the student and in the back office. 李思远 (20260002) has a
// loan, so the slider stays at 1 倍.
test.describe.configure({ mode: 'serial' });
const DAY = 'app_private.cn_date(now())';
const HOLDING = `(select id from public.wealth_holdings where student_no = '20260001' and leverage = 10)`;
let RATE = 0;
const as = (login: string) =>
  `select set_config('request.jwt.claims', json_build_object('sub', (select id from public.profiles where login_id = '${login}'), 'role', 'authenticated')::text, false);`;
test.beforeAll(() => {
  resetData();
  sql(`insert into public.wealth_navs (product, day, change, rate, nav) values ('gold', ${DAY}, 5.65, 5.65, 1.0565)`);
  RATE = Number(sql(`${as('teller01')} select public.wealth_quote('20260001') -> 'leverage' ->> 'rate'`).split('\n').at(-1));
});

const md = (date: string) => `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;
const rate2 = () => `${RATE.toFixed(2)}%/周`;
const daily = () => Math.floor((900 * Math.round(RATE * 10_000)) / 70_000);
const centi = (c: number) => `${Math.trunc(c / 100)}.${String(c % 100).padStart(2, '0')}`;
const pick = (page: Page, name: string) => page.locator('.dc-seg label', { hasText: name }).click();
const products = (page: Page) => page.getByRole('radiogroup', { name: '品种' }).locator('.dc-choice');
const slider = (page: Page) => page.getByRole('slider', { name: '倍数' });
const value = (page: Page) => page.locator('.dc-slider-value');

async function serve(page: Page, search: string, name: string) {
  await signIn(page, '工作人员', 'teller01');
  await expect(page).toHaveURL(/\/counter$/);
  await page.getByRole('searchbox', { name: '搜索学生' }).fill(search);
  await page.locator('.dc-list-link', { hasText: name }).click();
  await expect(page.locator('.dc-person-name')).toHaveText(name);
  await pick(page, '理财');
}

test('柜台: 倍数 by dragging and keys, what it borrows, the confirmation, and the holding on 10 倍', async ({ page }) => {
  expect(RATE).toBeGreaterThan(0);
  await serve(page, 'zxm', '张小明');
  await expect(page.locator('.dc-notice', { hasText: '理财可能亏损' })).toContainText('加了杠杆的涨跌放大几倍，还要付利息，亏完会自动平仓。');
  await expect(slider(page)).toBeEnabled();
  await expect(slider(page)).toHaveValue('1');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '1 倍 · 不借钱');
  await expect(value(page)).toHaveText('1 倍 · 不借钱');
  await expect(page.locator('.dc-slider-scale span')).toHaveText(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  await expect(page.locator('.dc-slider-scale .is-current')).toHaveText('1');

  await products(page).filter({ hasText: '黄金' }).click();
  await page.getByPlaceholder('请输入金额').fill('100');
  await expect(page.getByText('按黄金当前净值 1.0565 买入 100 HTB。净值涨 1%，这笔理财也涨 1%；明天起可以卖出。')).toBeVisible();

  // Keys: End to 10, an arrow one step, Home back to 1.
  await slider(page).focus();
  await page.keyboard.press('End');
  await expect(value(page)).toHaveText('10 倍');
  await page.keyboard.press('ArrowLeft');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '9 倍');
  await expect(page.locator('.dc-slider-scale .is-current')).toHaveText('9');
  await page.keyboard.press('Home');
  await expect(value(page)).toHaveText('1 倍 · 不借钱');

  // Dragging the thumb to the right end.
  const box = (await slider(page).boundingBox())!;
  await page.mouse.move(box.x + 16, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
  await page.mouse.move(box.x + box.width + 20, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(value(page)).toHaveText('10 倍');
  await expect(slider(page)).toHaveValue('10');

  await expect(page.locator('.dc-caption', { hasText: '借 900 HTB' })).toHaveText(
    `借 900 HTB，一起按黄金当前净值 1.0565 买入。净值涨 1%，现值涨约 10 HTB；借来的按 ${rate2()} 计息，每天 ${centi(daily())} HTB。`
    + '净值跌到 0.9509 左右就亏完，系统自动平仓，不欠款。');
  const receipt = page.locator('aside[aria-label="办理单"]');
  await expect(receipt).toContainText('买理财（正在办理）黄金 10 倍，净值 1.0565−100');

  await page.getByRole('button', { name: '买入理财', exact: true }).click();
  const sheet = page.locator('.dc-sheet');
  await expect(sheet.locator('.dc-kv > div')).toHaveText([
    '品种黄金', '倍数10 倍', '借来的金额900 HTB（不进活期）', `周利率${Number(RATE.toFixed(4))}%/周（买入时锁定）`, `每天利息${centi(daily())} HTB`,
    '平仓净值0.9509（约数，没算利息）', '买入净值1.0565（今天）', '可以卖出明天起', '期限没有期限，卖出前一直随净值涨跌', '活期余额108 → 8 HTB',
  ]);
  await expect(sheet.locator('.dc-caption.is-danger')).toHaveText('涨跌放大 10 倍，还要付利息。亏完会自动平仓，最多亏光本金 100 HTB，不欠款。');
  await confirmIn(page, '确认买入');
  await expect(page.locator('.dc-toast')).toHaveText('已买入黄金 100 HTB，10 倍，净值 1.0565');
  await expect(receipt).toContainText('买理财黄金 10 倍，净值 1.0565 · HT');
  await expect(slider(page)).toHaveValue('1');
  expect(sql(`select leverage || ' ' || borrowed || ' ' || loan_rate from public.wealth_holdings where id = ${HOLDING}`)).toBe(`10 900 ${RATE.toFixed(4)}`);
  await expect(page.locator('.dc-list-item')).toHaveText([
    `黄金 · 10 倍 · 本金 100 HTB，现在值 100.00 HTB持平 · 借 900 HTB · ${rate2()} · 利息 0.00 HTB · 跌到净值 0.9509 平仓 · 今天 按净值 1.0565 买入明天可卖`,
  ]);
});

test('柜台: 卖出 says the interest taken; once at 0 the system liquidates it: 已平仓, not sold, for the student too', async ({ page }) => {
  // Bought yesterday with a day's interest, so 卖出 is offered and says what it took.
  const worth = 10000 - daily();
  sql(`update public.wealth_holdings set opened_on = ${DAY} - 1, starts_on = ${DAY}, interest_centi = ${daily()}, value_centi = ${worth}
    where id = ${HOLDING}`);
  await serve(page, 'zxm', '张小明');
  await page.getByRole('button', { name: '卖出黄金 100 HTB' }).click();
  await expect(page.locator('.dc-sheet')).toContainText(`现值 ${centi(worth)} HTB（已扣利息 ${centi(daily())} HTB）转回活期`);
  await page.locator('.dc-sheet').getByRole('button', { name: '取消' }).click();

  // The net value falls past where it is all lost: at 0 the system sells it for 0 HTB.
  sql(`update public.wealth_holdings set value_centi = 0 where id = ${HOLDING}; select app_private.liquidate_wealth(${DAY})`);
  const closed = sql(`select h.status || ' ' || t.amount from public.wealth_holdings h join public.txns t on t.id = h.close_txn where h.id = ${HOLDING}`);
  expect(closed).toBe('liquidated 0');
  const today = sql(`select ${DAY}`);
  await page.reload();
  await page.getByRole('searchbox', { name: '搜索学生' }).fill('zxm');
  await page.locator('.dc-list-link', { hasText: '张小明' }).click();
  await pick(page, '理财');
  const row = page.locator('.dc-list-item');
  await expect(row).toHaveText([`黄金 · 10 倍 · 本金 100 HTB，拿回 0.00 HTB亏 −100.00 HTB · 借 900 HTB · 利息 ${centi(daily())} HTB · ${md(today)} 亏完自动平仓已平仓`]);
  await expect(row.locator('.dc-tag')).toHaveText('已平仓');
  await expect(row.locator('.dc-tag .dc-icon')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^卖出/ })).toHaveCount(0);
});

test('学生: 我的理财 on leverage says how far it may fall, and 已平仓 once liquidated', async ({ page }) => {
  // A second one on 3 倍, still open, bought by teller01.
  sql(`${as('teller01')} select public.buy_wealth(gen_random_uuid(), '20260001', 'gold', 5, 3)`);
  await signIn(page, '学生', '20260001');
  await expect(page).toHaveURL(/\/student$/);
  await page.goto('/student/credit');
  const rows = page.locator('.dc-list-item');
  await expect(rows.filter({ hasText: '3 倍' })).toContainText('持平 · 借 10 HTB · 利息 0.00 HTB · 跌 33% 左右会亏完 · 今天 买入');
  await expect(rows.filter({ hasText: '3 倍' })).not.toContainText('净值');
  await expect(rows.filter({ hasText: '10 倍' }).locator('.dc-tag')).toHaveText('已平仓');
});

test('后台「理财」: what is borrowed and its interest by product and per holding', async ({ page }) => {
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/wealth');
  const products = page.locator('table').first();
  await expect(products.locator('thead th')).toHaveText(['品种', '当前净值', '净值日期', '涨跌', '持有笔数', '本金 HTB', '借来的 HTB', '累计利息 HTB', '现值 HTB']);
  await expect(products.locator('tbody tr', { hasText: '黄金' }).locator('td').nth(6)).toHaveText('10');
  await expect(products.locator('tfoot td').nth(6)).toHaveText('10');
  const held = page.getByRole('table', { name: '持有中的理财' });
  await expect(held.locator('thead th')).toHaveText(['学生', '品种', '倍数', '本金', '借来的', '周利率', '累计利息', '买入净值', '平仓净值', '现值', '盈亏', '买入日']);
  const row = held.locator('tbody tr', { hasText: '张小明' });
  await expect(row.locator('td').nth(2)).toHaveText('3 倍');
  await expect(row.locator('td').nth(4)).toHaveText('10 HTB');
  await expect(row.locator('td').nth(5)).toHaveText(rate2());
  await expect(row.locator('td').nth(8)).toHaveText('0.7043'); // 1.0565 × 2 ÷ 3
});

test('柜台: with a loan not repaid the slider stays at 1 倍 and says why', async ({ page }) => {
  sql(`insert into public.terms (name, starts_on, ends_on) values ('本学期', ${DAY} - 30, ${DAY} + 40);
    ${as('teller01')} select public.open_loan(gen_random_uuid(), '20260002', 10, '买书', 'installment', 2, 'account')`);
  await serve(page, 'lsy', '李思远');
  await expect(slider(page)).toBeDisabled();
  await expect(slider(page)).toHaveValue('1');
  await expect(value(page)).toHaveText('1 倍 · 不借钱');
  await expect(page.locator('.dc-slider .dc-field-hint')).toHaveText('有贷款没还清，只能按 1 倍买入。');
  await expect(slider(page)).toHaveAccessibleDescription('有贷款没还清，只能按 1 倍买入。');
});
