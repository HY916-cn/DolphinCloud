import { expect, test, type Page } from '@playwright/test';
import { confirmIn, endDuty, fillBox, resetData, signIn, startDuty, sql } from './helpers';

// The counter (M3, PHASE-1.md §7.5–7.7) on the seed data (supabase/seed.sql): teller01 serves 张小明 (20260001,
// balance 108) and 李思远 (20260002, balance 70). Tests run in order and each one builds on the balances before it.
test.describe.configure({ mode: 'serial' });
test.beforeAll(() => {
  resetData();
  fillBox();
});

// A visit starts by searching (number, name, pinyin, initials or class) and tapping the student.
async function findStudent(page: Page, query: string, name: string) {
  await page.getByRole('searchbox', { name: '搜索学生' }).fill(query);
  await page.locator('.dc-list-link', { hasText: name }).click();
  await expect(page.locator('.dc-person-name')).toHaveText(name);
}

const pick = (page: Page, name: string) => page.locator('.dc-seg label', { hasText: name }).click();
const receipt = (page: Page) => page.locator('aside[aria-label="办理单"]');
const reverse = async (page: Page, reason: string) => {
  await page.locator('.dc-sheet .dc-check', { hasText: reason }).click();
  await confirmIn(page, '确认冲正');
};

test('one visit: deposit, then an exchange from the account, then back to the search', async ({ page }) => {
  await signIn(page, '工作人员', 'teller01');
  await expect(page).toHaveURL(/\/counter$/);
  await findStudent(page, 'zxm', '张小明');
  await expect(page.locator('.dc-person')).toContainText('108');
  // The face-value boxes offer no earlier counts.
  const faces = page.locator('.dc-qty-input');
  expect(await faces.count()).toBeGreaterThan(0);
  expect(await faces.evaluateAll((els) => els.map((e) => e.getAttribute('autocomplete')))).toEqual(Array(await faces.count()).fill('off'));
  await page.getByLabel('增加一张 10 元').click();
  await page.getByLabel('增加一张 10 元').click();
  await page.getByLabel('增加一张 2 元').click();
  await expect(receipt(page)).toContainText('办理后余额130 HTB');
  // A deposit is confirmed in a sheet too.
  await page.getByRole('button', { name: '确认存款 22 HTB' }).click();
  await expect(page.locator('.dc-sheet-title')).toHaveText('为张小明存款 22 HTB？');
  await expect(page.locator('.dc-sheet-text')).toHaveText('请核对面额，确认后存入活期。');
  await expect(page.locator('.dc-sheet .dc-kv > div')).toHaveText(['学生张小明 · 学号 20260001', '面额10 元 × 2 张、2 元 × 1 张', '存款金额22 HTB', '存后余额130HTB']);
  await confirmIn(page, '确认存款');
  await expect(receipt(page)).toContainText('10 元 × 2 张、2 元 × 1 张 · HT');
  await expect(page.locator('.dc-person')).toContainText('130');

  await pick(page, '兑换');
  await page.locator('.dc-tile', { hasText: '海豚书签' }).click();
  await page.getByRole('button', { name: '确认兑换 10 HTB' }).click();
  await expect(page.locator('.dc-sheet')).toContainText('扣款后余额120 HTB');
  await confirmIn(page, '确认兑换');
  await expect(page.locator('.dc-person')).toContainText('120');

  // 结束办理 says what the visit did first; 继续办理 stays.
  await receipt(page).getByRole('button', { name: '结束办理 2 笔' }).click();
  await expect(page.locator('.dc-sheet-title')).toHaveText('结束张小明的办理？');
  await expect(page.locator('.dc-sheet-text')).toHaveText('已办 2 笔：存款 +22、兑换 海豚书签 × 1 −10，当前余额 120 HTB。结束后回到查找学生。');
  await confirmIn(page, '继续办理');
  await expect(page.locator('.dc-sheet')).toHaveCount(0);
  await expect(page.locator('.dc-person-name')).toHaveText('张小明');
  await page.getByRole('button', { name: '返回' }).click();
  await confirmIn(page, '结束办理');
  const summary = page.locator('.dc-notice-success');
  await expect(summary).toContainText('张小明：办理完成');
  await expect(summary).toContainText('存款 +22；兑换 海豚书签 × 1 −10。当前余额 120 HTB');
  await expect(page.getByRole('searchbox', { name: '搜索学生' })).toBeFocused();
  await expect(page.locator('ul[aria-label="今天办理过的学生"]')).toContainText('张小明');
});

test('one visit: withdraw within the limits, a cash exchange, and 冲正 from the 办理单', async ({ page }) => {
  await signIn(page, '工作人员', 'teller01');
  await findStudent(page, '李思远', '李思远');
  await pick(page, '取款');
  const amount = page.getByPlaceholder('请输入金额');
  await amount.fill('80');
  await expect(page.getByRole('button', { name: '金额超出可取范围' })).toBeDisabled();
  await expect(page.locator('.dc-field-hint')).toContainText('余额不足');
  await amount.fill('28');
  // 配钞: the notes from the cash box, read-only, smallest face first.
  const payout = page.getByRole('group', { name: '配钞' });
  await expect(payout.locator('output')).toHaveText(['1张', '1张', '1张', '2张']);
  await expect(payout.locator('output').last()).toHaveAttribute('aria-label', '10 元 2 张');
  await page.getByRole('button', { name: '确认取款 28 HTB' }).click();
  await expect(page.locator('.dc-sheet')).toContainText('10 元 × 2 张、5 元 × 1 张、2 元 × 1 张、1 元 × 1 张');
  await confirmIn(page, '确认取款');
  await expect(receipt(page)).toContainText('取款');
  await expect(page.locator('.dc-person')).toContainText('42');

  await pick(page, '兑换');
  await page.locator('.dc-tile', { hasText: '海浪中性笔' }).click();
  await page.locator('.dc-choice', { hasText: '现金支付' }).click();
  await expect(page.getByRole('button', { name: '收款不足，还差 6 HTB' })).toBeDisabled();
  await page.getByLabel('增加一张 10 元').click();
  await page.getByRole('button', { name: '确认兑换 6 HTB' }).click();
  await expect(page.locator('.dc-sheet')).toContainText('现金支付');
  await expect(page.locator('.dc-sheet')).toContainText('找零4 HTB（2 元 × 2 张）');
  await confirmIn(page, '确认兑换');
  await expect(receipt(page)).toContainText('现金收 10 HTB，找零 4 HTB（2 元 × 2 张）');

  // A wrong exchange is put right where it shows: the pen goes back to stock, the balance stays.
  await receipt(page).getByRole('button', { name: '冲正兑换 海浪中性笔 × 1' }).click();
  await expect(page.locator('.dc-sheet')).toContainText('李思远 · 兑换 海浪中性笔 × 1 现金');
  await reverse(page, '业务选错');
  await expect(receipt(page)).toContainText('兑换 海浪中性笔 × 1（已冲正）');
  await expect(receipt(page).getByRole('button', { name: '结束办理 1 笔' })).toBeVisible();
  await expect(page.locator('.dc-person')).toContainText('42');
});

test.describe(() => {
  test.use({ serviceWorkers: 'block' }); // page.route sees the box read
  test('配钞 the cash box cannot make: what is short, the notes to fetch, and no 取款; 换一位 says what is not done', async ({ page }) => {
    // The box holds one 10 元 and one 1 元 note.
    await page.route('**/rest/v1/rpc/duty_cash', (route) => route.fulfill({ json: {
      denominations: [1, 2, 5, 10], cash_txns: [],
      ...Object.fromEntries(['float', 'income', 'payout', 'expected'].map((k) => [k, { counts: { 1: 1, 2: 0, 5: 0, 10: 1 }, amounts: { 1: 1, 10: 10 }, total: 11 }])),
    } }));
    await signIn(page, '工作人员', 'teller01');
    await findStudent(page, '李思远', '李思远');
    await pick(page, '取款');
    await page.getByPlaceholder('请输入金额').fill('7');
    const short = page.locator('.dc-notice', { hasText: '储蓄盒里的零钱凑不出 7 HTB' });
    await expect(short).toContainText('现有零钱最多付 1 HTB，还差 6 HTB。请再拿 6 HTB 备用金（5 元 × 1 张、1 元 × 1 张）放进储蓄盒，登记后再办理。');
    const payout = page.getByRole('group', { name: '配钞' });
    await expect(payout.locator('.dc-qty-sum')).toHaveText(['盒里1', '盒里0', '盒里0', '盒里1']);
    await expect(payout.locator('output')).toHaveText(['1张', '0张', '0张', '0张']);
    await expect(page.getByRole('button', { name: '零钱不够' })).toBeDisabled();
    await page.getByPlaceholder('请输入金额').fill('11');
    await expect(short).toHaveCount(0);
    await expect(page.getByRole('button', { name: '确认取款 11 HTB' })).toBeEnabled();

    await page.getByRole('button', { name: '换一位' }).click();
    await expect(page.locator('.dc-sheet-text')).toHaveText('还没有办理业务。正在录入的取款 11 HTB 还没有办理，结束后不保存。结束后回到查找学生。');
    await confirmIn(page, '结束办理');
    await expect(page.getByRole('searchbox', { name: '搜索学生' })).toBeVisible();
  });
});

test('今日业务: today\'s totals, 冲正 of the deposit, and back to that student', async ({ page }) => {
  await signIn(page, '工作人员', 'teller01');
  await page.locator('.dc-nav-item', { hasText: '今日业务' }).click();
  await expect(page).toHaveURL(/\/counter\/today$/);
  // The seed has deposits of its own today, so the totals are read first and must drop by this one. Until the day
  // has loaded they show 0, so they are read once its rows are there: the list and the totals come from one answer.
  const deposit = page.locator('.dc-txn', { hasText: '张小明 · 存款 22 HTB' });
  await expect(deposit).toBeVisible();
  const deposits = page.locator('aside[aria-label="今日合计"] .dc-kv > div', { hasText: '存款' }).locator('dd');
  await expect(deposits).toHaveText(/^\d+ 笔 · \d+ HTB$/);
  const [count, sum] = (await deposits.innerText()).match(/\d+/g)!.map(Number);
  await deposit.getByRole('button', { name: /^冲正/ }).click();
  await reverse(page, '金额录错');
  await expect(page.locator('.dc-notice-success')).toContainText('当前余额 98 HTB');
  await expect(deposit).toContainText('（已冲正）');
  await expect(deposit.getByRole('button', { name: /^冲正/ })).toHaveCount(0);
  await expect(deposits).toHaveText(`${count - 1} 笔 · ${sum - 22} HTB`);

  await deposit.getByRole('link', { name: '为张小明继续办理' }).click();
  await expect(page).toHaveURL(/\/counter\?s=20260001$/);
  await expect(page.locator('.dc-person')).toContainText('98');
});

test('offline deposit is registered, then uploaded once online', async ({ page, context }) => {
  await signIn(page, '工作人员', 'teller01');
  await expect(page).toHaveURL(/\/counter$/);
  await expect(page.getByRole('searchbox', { name: '搜索学生' })).toBeVisible(); // on duty
  await page.waitForLoadState('networkidle'); // the roster is kept for offline searches
  await context.setOffline(true);
  await expect(page.locator('.dc-notice', { hasText: '离线登记' })).toBeVisible();
  await findStudent(page, '20260002', '李思远');
  await expect(page.getByRole('radio', { name: '取款' })).toBeDisabled();
  await page.getByLabel('增加一张 5 元').click();
  await expect(receipt(page)).toContainText('办理后余额待上传');
  await page.getByRole('button', { name: '确认存款 5 HTB' }).click();
  await confirmIn(page, '登记存款');
  await expect(receipt(page)).toContainText('存款（离线登记）');
  await expect(receipt(page)).toContainText('联网后入账');
  await expect(receipt(page).getByRole('button', { name: /^冲正/ })).toHaveCount(0);

  await context.setOffline(false);
  await receipt(page).getByRole('button', { name: '结束办理 1 笔' }).click();
  await confirmIn(page, '结束办理');
  await expect(page.locator('.dc-notice-success')).toContainText('存款（离线登记） +5');
  await expect(page.locator('.dc-notice', { hasText: '有 1 笔离线存款待上传' })).toBeVisible();
  await page.getByRole('button', { name: '上传' }).click();
  await expect(page.locator('.dc-notice', { hasText: '待上传' })).toHaveCount(0);
  await findStudent(page, 'lsy', '李思远');
  await expect(page.locator('.dc-person')).toContainText('47');
});

test.describe(() => {
  test.use({ serviceWorkers: 'block' }); // page.route sees the app's own requests only
  test('a new device that loses the network before it knows 上班 still registers offline deposits', async ({ page, context }) => {
    await page.route('**/rest/v1/duty?*', () => {}); // the answer never comes
    await signIn(page, '工作人员', 'teller01');
    await expect(page).toHaveURL(/\/counter$/);
    await expect(page.locator('[aria-label="正在读取上班状态"]')).toBeVisible();
    await context.setOffline(true);
    await expect(page.locator('.dc-notice', { hasText: '离线登记' })).toBeVisible();
    await expect(page.getByRole('searchbox', { name: '搜索学生' })).toBeVisible();
  });
});

test('the counter reopens without a network once installed', async ({ page, context }) => {
  await signIn(page, '工作人员', 'teller01');
  await expect(page).toHaveURL(/\/counter$/);
  const registered = await page.evaluate(() =>
    navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(() => 'ready', (e) => String(e)));
  expect(registered).toBe('ready');
  await page.reload(); // served through the service worker, which also keeps /config.js
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.dc-top-title')).toContainText('办理');
  await expect(page.locator('.dc-notice', { hasText: '离线登记' })).toBeVisible();
  await context.setOffline(false);
});

test('切换账号 lists this device’s accounts and 添加账号; 退出账号 comes back to it', async ({ page }) => {
  await signIn(page, '工作人员', 'teller01', '/login?add=1', undefined, true);
  await expect(page).toHaveURL(/\/counter$/);
  await signIn(page, '学生', '20260001', '/login?add=1');
  await expect(page).toHaveURL(/\/student$/);

  // 我的 holds 切换账号 and 退出账号; 切换账号 lists the accounts, and 添加账号 opens the sign-in form on its own.
  await page.goto('/student/me');
  await page.locator('.dc-list-link', { hasText: '切换账号' }).click();
  await expect(page).toHaveURL(/\/login\?switch=1$/);
  await expect(page.locator('.dc-login-title')).toHaveText('切换账号');
  const accounts = page.getByRole('list', { name: '本机账号' });
  await expect(accounts.locator('[aria-current="true"]')).toContainText('张小明');
  await expect(page.getByPlaceholder('请输入密码')).toHaveCount(0);
  await accounts.locator('.dc-list-link', { hasText: '添加账号' }).click();
  await expect(page).toHaveURL(/\/login\?add=1$/);
  await expect(page.locator('.dc-login-title')).toHaveText('欢迎登录');
  await page.getByRole('link', { name: '返回切换账号' }).click();
  await expect(page).toHaveURL(/\/login\?switch=1$/);
  await expect(accounts.getByRole('button', { name: '保存登录' })).toHaveCount(0);
  await accounts.locator('.dc-list-link', { hasText: '柜员小林' }).click();
  await expect(page.locator('.dc-sheet')).toContainText('你是柜员小林吗？');
  await confirmIn(page, '是，切换');
  await expect(page).toHaveURL(/\/counter$/);

  // 张小明 was not saved: switching back asks for the password.
  await page.goto('/login?switch=1');
  await accounts.locator('.dc-list-link', { hasText: '张小明' }).click();
  await page.locator('.dc-sheet input[type="password"]').fill('a12345678');
  await confirmIn(page, '切换');
  await expect(page).toHaveURL(/\/student$/);

  // 我的 holds the 在此设备保存登录 switch: off takes a tap, on asks for the password.
  await page.goto('/login?switch=1');
  await accounts.locator('.dc-list-link', { hasText: '柜员小林' }).click();
  await confirmIn(page, '是，切换');
  await expect(page).toHaveURL(/\/counter$/);
  await page.goto('/counter/me');
  const keep = page.getByRole('switch', { name: /在此设备保存登录/ });
  await expect(keep).toBeChecked();
  await page.locator('.dc-switch', { hasText: '在此设备保存登录' }).click();
  await expect(keep).not.toBeChecked();
  await expect(page.locator('.dc-sheet')).toHaveCount(0);
  await page.locator('.dc-switch', { hasText: '在此设备保存登录' }).click();
  await page.locator('.dc-sheet input[type="password"]').fill('a12345678');
  await confirmIn(page, '确认保存');
  await expect(keep).toBeChecked();

  // On duty, 切换账号 and 退出账号 ask to go off duty first: 去下班 opens 点储蓄盒 on 考勤.
  await page.goto('/counter/me');
  await page.locator('.dc-list-link', { hasText: '切换账号' }).click();
  await expect(page.locator('.dc-sheet-title')).toHaveText('还没有下班');
  await expect(page.locator('.dc-sheet-text')).toHaveText(/^你 \d+月\d+日 \d\d:\d\d 开始的上班还没有下班。下班要先点储蓄盒、打印总结。直接切换时，这次上班不结束，储蓄盒里的现金仍算在这次上班，下次登录后再下班。$/);
  await expect(page.locator('.dc-sheet-actions .dc-btn')).toHaveText(['取消', '仍要切换', '去下班']);
  await confirmIn(page, '去下班');
  await expect(page).toHaveURL(/\/counter\/attendance\?count=1$/);
  await expect(page.locator('section[aria-label="点储蓄盒"]')).toBeVisible();
  await page.goto('/counter/me');
  await page.locator('.dc-list-link', { hasText: '切换账号' }).click();
  await confirmIn(page, '仍要切换');
  await expect(page).toHaveURL(/\/login\?switch=1$/);
  await page.goto('/counter/me');
  await page.locator('.dc-list-link', { hasText: '退出账号' }).click();
  await expect(page.locator('.dc-sheet-text')).toContainText('直接退出时，这次上班不结束');
  await confirmIn(page, '取消');
  await expect(page.locator('.dc-sheet')).toHaveCount(0);

  // 退出账号 comes back to 切换账号, where the other account is a tap and its password away.
  await page.locator('.dc-list-link', { hasText: '退出账号' }).click();
  await confirmIn(page, '仍要退出');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.dc-login-title')).toHaveText('切换账号');
  await expect(accounts).not.toContainText('柜员小林');
  await accounts.locator('.dc-list-link', { hasText: '张小明' }).click();
  await page.locator('.dc-sheet input[type="password"]').fill('a12345678');
  await confirmIn(page, '切换');
  await expect(page).toHaveURL(/\/student$/);
});

test.describe(() => {
  // The service worker's fetches are not routed; without it the duty request is.
  test.use({ serviceWorkers: 'block' });
  test('the counter stays closed while 上班 cannot be confirmed', async ({ page }) => {
    await page.route(/\/rest\/v1\/duty\?/, (route) => route.fulfill({ status: 400, contentType: 'application/json', body: '{"message":"test"}' }));
    await signIn(page, '工作人员', 'teller01');
    await expect(page).toHaveURL(/\/counter$/);
    await expect(page.locator('.dc-notice-danger')).toContainText('暂时无法确认上班状态', { timeout: 10_000 });
    await expect(page.getByRole('searchbox', { name: '搜索学生' })).toHaveCount(0);
    await page.unroute(/\/rest\/v1\/duty\?/);
    await page.getByRole('button', { name: '重试' }).click();
    await expect(page.getByRole('searchbox', { name: '搜索学生' })).toBeVisible();
  });
});

test('closing the app signs out an account not saved on this device; a saved one stays signed in', async ({ page: first }) => {
  let page = first;
  // A new tab shares localStorage but not sessionStorage: what reopening the browser or the home-screen app finds.
  const reopen = async () => {
    const next = await page.context().newPage();
    await page.close();
    page = next;
    await page.goto('/');
  };
  await signIn(page, '学生', '20260001');
  await expect(page).toHaveURL(/\/student$/);
  await reopen();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.dc-login-title')).toHaveText('切换账号');

  await signIn(page, '学生', '20260001', '/login?add=1', undefined, true);
  await expect(page).toHaveURL(/\/student$/);
  await reopen();
  await expect(page).toHaveURL(/\/student$/);

  // Turning 在此设备保存登录 off signs it out at the next reopen too.
  await page.goto('/student/me');
  await page.locator('.dc-switch', { hasText: '在此设备保存登录' }).click();
  await expect(page.getByRole('switch', { name: /在此设备保存登录/ })).not.toBeChecked();
  await reopen();
  await expect(page).toHaveURL(/\/login$/);
});

test('the student sees the counter\'s work', async ({ page }) => {
  await signIn(page, '学生', '20260001');
  await expect(page.locator('.dc-balance-amount')).toContainText('98');
  await expect(page.locator('.dc-txns')).toContainText('兑换 · 海豚书签');
  await expect(page.locator('.dc-txns')).toContainText('（已冲正）');
});

test('下班 may skip printing the summary, and 办理 waits for 上班 again', async ({ page }) => {
  await signIn(page, '工作人员', 'teller01');
  await expect(page).toHaveURL(/\/counter$/);
  await page.locator('.dc-nav-item', { hasText: '考勤' }).click();
  await endDuty(page, true);
  await page.locator('.dc-nav-item', { hasText: '办理' }).click();
  await expect(page.locator('.dc-empty', { hasText: '未上班' })).toBeVisible();
  await startDuty(page);
  await expect(page.getByRole('searchbox', { name: '搜索学生' })).toBeVisible();
});

test.describe(() => {
  test.use({ serviceWorkers: 'block' }); // page.route sees the app's own requests only
  test('an offline deposit the server cannot take for now (5xx) stays waiting and goes up by itself', async ({ page, context }) => {
    const balance = () => Number(sql(`select balance from public.accounts where student_no = '20260002'`));
    const before = balance();
    await signIn(page, '工作人员', 'teller01');
    await expect(page).toHaveURL(/\/counter$/);
    await expect(page.getByRole('searchbox', { name: '搜索学生' })).toBeVisible(); // on duty
    await page.waitForLoadState('networkidle');
    await context.setOffline(true);
    await findStudent(page, '20260002', '李思远');
    await page.getByLabel('增加一张 5 元').click();
    await page.getByRole('button', { name: '确认存款 5 HTB' }).click();
    await confirmIn(page, '登记存款');
    await expect(receipt(page)).toContainText('存款（离线登记）');
    await context.setOffline(false);
    await receipt(page).getByRole('button', { name: '结束办理 1 笔' }).click();
    await confirmIn(page, '结束办理');

    let calls = 0;
    await page.route('**/rest/v1/rpc/deposit', (route) => (++calls === 1
      ? route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"no connection to the server"}' }) : route.continue()));
    const waiting = page.locator('.dc-notice', { hasText: '有 1 笔离线存款待上传' });
    await waiting.getByRole('button', { name: '上传' }).click();
    await expect.poll(() => calls).toBe(1);
    await expect(waiting.getByRole('button', { name: '上传' })).toBeEnabled();
    await expect(page.locator('.dc-notice-danger')).toHaveCount(0); // not 未能入账
    // The next try comes by itself about 5 s later.
    await expect(page.locator('.dc-notice', { hasText: '待上传' })).toHaveCount(0, { timeout: 15_000 });
    expect(calls).toBe(2);
    expect(balance()).toBe(before + 5);
  });
});
