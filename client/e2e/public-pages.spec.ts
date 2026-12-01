import { expect, test, type Page } from '@playwright/test';
import { resetData, signIn, sql } from './helpers';

// The three pages that need no sign-in (PHASE-2.md §16.4): 利率看板, 大屏时间 and 文件传输, with their links on the
// login page, and the bank admin's 文件传输 page. The tests run in order: a send made here is taken, then deleted.
test.describe.configure({ mode: 'serial' });
test.beforeAll(resetData);

let code = '';
const pickup = (page: Page) => page.locator('.dc-pickup-code');
const boxes = (page: Page) => page.getByRole('group', { name: '取件码' }).locator('input');
const typed = (page: Page) => expect.poll(() => boxes(page).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value)));
// The icon of each file row in a list, by its type.
// A panel of 利率看板 by its name.
const tile = (page: Page, name: string) => page.getByRole('region', { name });
// What the 行情条 shows, item by item: the name and the number, run together.
const tickerText = (page: Page) => page.locator('.dc-board-ticker-track > span').allTextContents();
const expectIcons = (page: Page, list: string, icons: string[]) => expect.poll(() => page.getByRole('list', { name: list })
  .locator('.dc-list-icon svg').evaluateAll((els) => els.map((e) => e.getAttribute('data-icon')))).toEqual(icons);

test('the login page links to the three pages, all on one 375×667 screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/login');
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  // They sit under 更多 in the top right corner; Esc closes it and returns focus to 更多.
  const more = page.locator('.dc-login-more summary');
  const list = page.getByRole('list', { name: '不用登录的功能' });
  await more.click();
  await expect(list.getByRole('link', { name: /^利率看板/ })).toBeVisible();
  await expect(list.getByRole('link', { name: /^大屏时间/ })).toBeVisible();
  await expect(list.getByRole('link', { name: /^文件传输/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(more).toBeFocused();
  // Staff sign-in has them too.
  await page.locator('.dc-seg label', { hasText: '工作人员' }).click();
  await more.click();
  await list.getByRole('link', { name: /^文件传输/ }).click();
  await expect(page).toHaveURL(/\/transfer$/);
  await page.goto('/login');
  await more.click();
  await list.getByRole('link', { name: /^利率看板/ }).click();
  await expect(page).toHaveURL(/\/board$/);
});

test('利率看板 sideways: every rate on one page, 活期 at the bank admin’s 本周锚点, a 行情条 of them all, no sign-in', async ({ page }) => {
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/rates');
  const anchor = (await page.getByRole('region', { name: '本周锚点' }).locator('.dc-stat').first().textContent())!.replace('本周锚点', '');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/board');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('海豚银行 · 利率实时');
  await expect(page.getByRole('status')).toHaveText(/^更新于 \d\d:\d\d:\d\d$/);
  await expect(page.locator('.dc-board-grid')).toHaveAttribute('aria-busy', 'false');
  // The three panels side by side, all showing.
  await expect(page.locator('.dc-board-grid > .dc-board-panel')).toHaveClass([/is-savings/, /is-loan/, /is-wealth/]);
  await expect(page.locator('.dc-board-panel h2')).toHaveText(['存款本周', '贷款本周', '理财今天']);
  const panels = ['存款周利率', '贷款周利率', '理财各品种今天的收益率'];
  for (const name of panels) await expect(tile(page, name)).toBeInViewport({ ratio: 1 });
  const tops = await Promise.all(panels.map(async (name) => (await tile(page, name).boundingBox())!.y));
  expect(new Set(tops).size).toBe(1);
  // 存款: 活期 first, on its own ground, then the five terms.
  const savings = tile(page, '存款周利率').locator('.dc-board-list > div');
  await expect(savings.locator('dt')).toHaveText(['活期', '定期 2 周', '定期 4 周', '定期 12 周', '定期 24 周', '定期 48 周']);
  await expect(savings.first()).toHaveClass('is-current');
  await expect(savings.first().locator('dd')).toHaveText(anchor);
  await expect(page.locator('.dc-board-list .is-current')).toHaveCount(1);
  await expect(tile(page, '贷款周利率').locator('dt')).toHaveText(['600 分', '750 分', '900 分', '1000 分']);
  await expect(page.locator('.dc-board-hero')).toHaveCount(0);
  // 理财: the six products in their order, each with its latest rate as public_rates gives it (— before its first net
  // value), and 休市 or its day under the name when that is so.
  const wealth = JSON.parse(sql(`select public_rates() -> 'wealth'`)) as { name: string; rate: number | null }[];
  const rows = tile(page, '理财各品种今天的收益率').locator('.dc-board-list > div');
  await expect(rows.locator('dt')).toHaveText(['国债', '黄金', '沪深 300', '创业板指', '恒生指数', '纳斯达克 100'].map((n) => new RegExp(`^${n}`)));
  await expect(rows.locator('dd')).toHaveText(wealth.map((w) => (w.rate === null ? '—' : /^[+−]?\d+(\.\d+)?%$/)));
  // The 行情条: every rate of the panels in their order, twice over, skipped by screen readers and moving.
  const ticker = page.locator('.dc-board-ticker');
  await expect(ticker).toHaveAttribute('aria-hidden', 'true');
  await expect(ticker.locator('a, button, [tabindex]')).toHaveCount(0);
  const numbers = (loc: ReturnType<Page['locator']>) => loc.evaluateAll((els) => els.map((e) => e.textContent!));
  const savingsDd = await numbers(savings.locator('dd'));
  const loanDd = await numbers(tile(page, '贷款周利率').locator('dd'));
  const wealthDd = await numbers(rows.locator('dd'));
  const wealthDt = ['国债', '黄金', '沪深 300', '创业板指', '恒生指数', '纳斯达克 100'];
  const once = [
    ...['活期', '定期 2 周', '定期 4 周', '定期 12 周', '定期 24 周', '定期 48 周'].map((n, i) => `${n}${savingsDd[i]}`),
    ...['600 分', '750 分', '900 分', '1000 分'].map((n, i) => `贷款 ${n}${loanDd[i]}`),
    ...wealthDt.map((n, i) => `${n}${wealthDd[i]}`),
  ];
  expect(await tickerText(page)).toEqual([...once, ...once]);
  // 理财 numbers red or green in the 行情条 as in the panel; the rest plain.
  const classes = (loc: ReturnType<Page['locator']>) => loc.evaluateAll((els) => els.map((e) => e.className));
  const tickerB = page.locator('.dc-board-ticker-track > span > b');
  expect((await classes(tickerB)).slice(10, 16)).toEqual(await classes(rows.locator('dd')));
  expect((await classes(tickerB)).slice(0, 10).every((c) => c === '')).toBe(true);
  const x = () => page.locator('.dc-board-ticker-track').evaluate((t) => new DOMMatrix(getComputedStyle(t).transform).m41);
  const x0 = await x();
  await expect.poll(x).toBeLessThan(x0 - 20);
  // 16:9 fits the screen: nothing to scroll, no panel or 行情条 spilling over, the 行情条 under the panels.
  for (const size of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 1280, height: 1000 }]) {
    await page.setViewportSize(size);
    const fit = await page.evaluate(() => {
      const board = document.querySelector('.dc-board')!;
      const spill = [...document.querySelectorAll('.dc-board-panel, .dc-board-head')]
        .some((p) => p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1);
      const grid = document.querySelector('.dc-board-grid')!.getBoundingClientRect();
      const bar = document.querySelector('.dc-board-ticker')!.getBoundingClientRect();
      const stage = document.querySelector('.dc-board-stage')!.getBoundingClientRect();
      return { scroll: board.scrollHeight - board.clientHeight, spill, under: bar.top >= grid.bottom, inside: bar.bottom <= stage.bottom + 1 };
    });
    expect(fit, `${size.width}×${size.height}`).toEqual({ scroll: 0, spill: false, under: true, inside: true });
  }
});

test('利率看板 standing up: the three panels in one column that scrolls itself after 5 s, and stops for 30 s when touched', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/board');
  const board = page.locator('.dc-board');
  await expect(page.getByRole('status')).toHaveText(/^更新于/);
  await expect(page.locator('.dc-board-ticker')).toBeVisible();
  // Turned up: the three one under another, no 行情条.
  await page.setViewportSize({ width: 1080, height: 1920 });
  await expect(page.locator('.dc-board-ticker')).toBeHidden();
  const panels = ['存款周利率', '贷款周利率', '理财各品种今天的收益率'];
  for (const name of panels) await expect(tile(page, name)).toBeVisible();
  const boxes = await Promise.all(panels.map(async (name) => (await tile(page, name).boundingBox())!));
  expect(boxes[1].y).toBeGreaterThan(boxes[0].y + boxes[0].height - 1);
  expect(boxes[2].y).toBeGreaterThan(boxes[1].y + boxes[1].height - 1);
  await page.reload();
  await expect(page.getByRole('status')).toHaveText(/^更新于/);
  const top = () => board.evaluate((b) => b.scrollTop);
  expect(await board.evaluate((b) => b.scrollHeight - b.clientHeight)).toBeGreaterThan(1);
  await page.waitForTimeout(4_000);
  expect(await top()).toBe(0);
  await expect.poll(top, { timeout: 5_000 }).toBeGreaterThan(50);
  // A key pauses it where it is.
  await page.keyboard.press('Shift');
  const held = await top();
  await page.waitForTimeout(1_500);
  expect(await top()).toBe(held);
});

test('利率看板 with 减少动态效果: no 行情条 sideways, no scrolling standing up', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/board');
  await expect(page.getByRole('status')).toHaveText(/^更新于/);
  await expect(tile(page, '理财各品种今天的收益率')).toBeVisible();
  await expect(page.locator('.dc-board-ticker')).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('.dc-board-ticker')).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1080, height: 1920 });
  await page.waitForTimeout(7_000);
  expect(await page.locator('.dc-board').evaluate((b) => b.scrollTop)).toBe(0);
});

test('大屏时间: Shanghai time to the second, calibrated', async ({ page }) => {
  await page.goto('/clock');
  await expect(page.locator('.dc-clock-time')).toHaveText(/^\d\d:\d\d:\d\d$/);
  await expect(page.locator('.dc-clock-date')).toHaveText(/^\d{1,2}月\d{1,2}日 星期[一二三四五六日]$/);
  const first = await page.locator('.dc-clock-time').textContent();
  await expect(page.locator('.dc-clock-time')).not.toHaveText(first!);
  await expect(page.getByText('未校准')).toHaveCount(0);
  expect(await page.title()).toBe('大屏时间');
});

test('发送 two small files for a pickup code', async ({ page }) => {
  await page.goto('/transfer');
  const steps = page.getByRole('list', { name: '步骤' }).locator('li');
  await expect(steps).toHaveText(['添加内容', '上传', '告诉对方取件码']);
  await expect(steps.first()).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('button', { name: '上传', exact: true })).toBeDisabled();
  await expect(page.getByRole('heading', { name: '这次的额度' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: '使用说明' }).locator('.dc-kv > div')).toHaveText([
    '保留时间7 天，到期自动删除', '文件个数一次至多 20 个', '单个文件100 MB 以内', '合计大小200 MB 以内', '文字一次至多 10,000 字', '上传次数同一网络每小时 10 次']);
  await page.locator('input[type="file"]').setInputFiles([
    { name: '报告.txt', mimeType: 'text/plain', buffer: Buffer.from('海豚银行 11 月报表') },
    { name: 'empty.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(0) },
  ]);
  await expect(page.getByRole('list', { name: '要发送的文件' }).locator('.dc-file-name')).toHaveText(['报告.txt', 'empty.bin']);
  await expectIcons(page, '要发送的文件', ['file-text', 'file']);
  // 这次的额度 holds the count and the total; the ActionBar only the button.
  const quota = page.getByRole('region', { name: '这次的额度' });
  await expect(quota.locator('.dc-progress-head')).toHaveText(['文件个数2 / 20', '合计大小1 KB / 200 MB']);
  await expect(page.locator('.dc-actions-total')).toHaveCount(0);
  await page.getByRole('button', { name: '上传 2 个文件' }).click();
  await expect(pickup(page)).toHaveText(/^\d{4}$/);
  code = (await pickup(page).textContent())!;
  await expect(steps.nth(2)).toHaveAttribute('aria-current', 'step');
  await expect(steps.nth(0)).toHaveClass('is-done');
  await expect(pickup(page)).toHaveAttribute('aria-label', `取件码 ${code}`);
  await expect(page.locator('.dc-pickup-due')).toHaveText(/^\d{1,2}月\d{1,2}日 \d\d:\d\d 到期$/);
  // 7 days from the server's clock, read on the browser's: a little either way.
  await expect(page.locator('.dc-pickup .dc-caption')).toHaveText(/^还剩 (7 天|6 天 23 小时)$/);
  await expect(page.getByRole('list', { name: '这次发出的内容' }).locator('.dc-list-item')).toHaveText(['报告.txt1 KB', 'empty.bin1 KB']);
  await expectIcons(page, '这次发出的内容', ['file-text', 'file']);
  await expect(page.getByText('2 个文件，合计 1 KB')).toBeVisible();
  await expect(page.locator('.dc-actions')).toHaveCount(0);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: '复制链接' }).click();
  await expect(page.locator('.dc-toast')).toHaveText('已复制');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${new URL(page.url()).origin}/transfer?code=${code}`);
  await page.getByRole('button', { name: '再发一批' }).click();
  await expect(page.getByRole('button', { name: '上传', exact: true })).toBeDisabled();
  await expect(steps.first()).toHaveAttribute('aria-current', 'step');
});

test('发送 lists each file with the icon of its type', async ({ page }) => {
  await page.goto('/transfer');
  await page.locator('input[type="file"]').setInputFiles(['计划.PDF', '名单.xlsx', '资料.zip', 'README']
    .map((name) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from('x') })));
  await expectIcons(page, '要发送的文件', ['file-text', 'file-sheet', 'file-archive', 'file']);
});

test('发送 more than 200 MB in all: the total turns red with what is over, and nothing can be sent', async ({ page }) => {
  await page.goto('/transfer');
  // Made in the page: Playwright's setInputFiles takes at most 50 MB.
  await page.locator('input[type="file"]').evaluate((input: HTMLInputElement) => {
    const files = new DataTransfer();
    for (const n of [90, 90, 30]) files.items.add(new File([new Uint8Array(n * 1_048_576)], `${n}.bin`));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const total = page.getByRole('region', { name: '这次的额度' }).locator('.dc-progress').last();
  await expect(total).toHaveClass(/is-danger/);
  await expect(total.locator('.dc-progress-head b')).toHaveText('210 MB / 200 MB');
  await expect(total.locator('.dc-caption')).toHaveText('超出 10 MB，请移除一些文件。');
  await expect(page.locator('.dc-notice-danger')).toContainText('合计太大');
  await expect(page.getByRole('button', { name: '上传 3 个文件' })).toBeDisabled();
});

test('接收 with the code lists the files and downloads them under their names', async ({ page }) => {
  await page.goto('/transfer');
  await page.getByRole('tab', { name: '接收' }).click();
  await expect(page.getByRole('button', { name: '取件' })).toBeDisabled();
  // The browser offers no earlier codes: every box has autocomplete off and its own name.
  expect(await boxes(page).evaluateAll((els) => els.map((e) => [e.getAttribute('name'), e.getAttribute('autocomplete'),
    e.getAttribute('autocorrect'), e.getAttribute('spellcheck'), e.getAttribute('data-form-type')])))
    .toEqual([1, 2, 3, 4].map((n) => [`pickup-${n}`, 'off', 'off', 'false', 'other']));
  await expect(page.locator('[autocomplete="one-time-code"]')).toHaveCount(0);
  // Typing moves on box by box.
  await boxes(page).first().click();
  await page.keyboard.type(code);
  await typed(page).toEqual([...code]);
  await expect(page.getByRole('list', { name: '步骤' }).locator('li[aria-current="step"]')).toHaveText('输入取件码');
  await page.getByRole('button', { name: '取件' }).click();
  const files = page.getByRole('list', { name: '文件' });
  await expect(files.locator('.dc-file-name')).toHaveText(['报告.txt', 'empty.bin']);
  await expectIcons(page, '文件', ['file-text', 'file']);
  await expect(files.locator('small')).toHaveText(['1 KB', '1 KB']);
  await expect(page.getByRole('list', { name: '步骤' }).locator('li[aria-current="step"]')).toHaveText('查看和下载');
  await expect(page.getByText(/^还剩 (7 天|6 天 23 小时)，有效期内可以反复下载。$/)).toBeVisible();
  await expect(page.getByText('2 个文件，合计 1 KB')).toBeVisible();
  await expect(page.getByRole('tabpanel', { name: '接收' }).getByRole('region', { name: '使用说明' }).locator('.dc-kv > div'))
    .toHaveText(['有效期生成后 7 天', '下载次数有效期内不限', '输错取件码连错 10 次后等 10 分钟']);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: '下载 报告.txt' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('报告.txt');
  expect((await import('node:fs')).readFileSync((await file.path())!, 'utf8')).toBe('海豚银行 11 月报表');
  // ?code= opens 接收 and takes it at once.
  await page.goto(`/transfer?code=${code}`);
  await expect(page.getByRole('tab', { name: '接收' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('list', { name: '文件' }).locator('.dc-list-item')).toHaveCount(2);
});

test('a wrong code says so and empties the boxes', async ({ page }) => {
  const wrong = sql(`select lpad(n::text, 4, '0') from generate_series(0, 9999) n where lpad(n::text, 4, '0') not in (select code from public.transfers) limit 1`);
  await page.goto('/transfer');
  await page.getByRole('tab', { name: '接收' }).click();
  await boxes(page).first().focus();
  // Pasting 4 digits fills all four boxes.
  await page.evaluate((text) => {
    const data = new DataTransfer();
    data.setData('text', text);
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
  }, wrong);
  await typed(page).toEqual([...wrong]);
  await page.getByRole('button', { name: '取件' }).click();
  await expect(page.locator('.dc-notice-danger')).toContainText('取件码不对或已过期请核对 4 位取件码。取件码在生成后 7 天内有效。');
  await typed(page).toEqual(['', '', '', '']);
  await expect(boxes(page).first()).toBeFocused();
  await expect(page.locator('.dc-code')).toHaveClass(/is-error/);
});

test('发送 a text alone: no upload, the code at once, and 接收 shows it as written', async ({ page }) => {
  await page.goto('/transfer');
  const field = page.getByRole('textbox', { name: /^文字/ });
  const hint = page.locator('#send-text-hint');
  await expect(hint).toHaveText('可以只发文字，不带文件。0 / 10,000 字');
  // Only spaces and line breaks is no text.
  await field.fill('  \n  ');
  await expect(page.getByRole('button', { name: '上传', exact: true })).toBeDisabled();
  const text = '王老师：\n  周五带课本 <b>不加粗</b>\nhttps://example.com/运动会';
  await field.fill(`  ${text}\n`);
  const n = [...text].length;
  await expect(hint.locator('.dc-field-count')).toHaveText(`${n} / 10,000 字`);
  // 这次的额度 has only the text's bar.
  await expect(page.getByRole('region', { name: '这次的额度' }).locator('.dc-progress-head')).toHaveText([`文字${n} / 10,000 字`]);
  const uploads: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/upload/')) uploads.push(r.url()); });
  await page.getByRole('button', { name: '发送文字' }).click();
  await expect(pickup(page)).toHaveText(/^\d{4}$/);
  const textCode = (await pickup(page).textContent())!;
  expect(uploads).toEqual([]);
  const sent = page.getByRole('list', { name: '这次发出的内容' }).locator('.dc-list-item');
  await expect(sent).toHaveText([`文字${n} 字`]);
  await expectIcons(page, '这次发出的内容', ['file-text']);
  await expect(page.getByText(`文字 ${n} 字`, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '再发一批' }).click();
  await expect(field).toHaveValue('');
  // 接收: the text as plain text, trimmed, line breaks and spaces kept, no HTML and no links; no file list.
  await page.goto(`/transfer?code=${textCode}`);
  const shown = page.locator('.dc-transfer-text');
  await expect(shown).toHaveJSProperty('textContent', text);
  await expect(shown.locator('b, a')).toHaveCount(0);
  await expect(page.getByRole('list', { name: '文件' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: `文字 ${n} 字` })).toBeVisible();
  await expect(page.locator('p.dc-caption', { hasText: /^文字 \d+ 字$/ })).toHaveText(`文字 ${n} 字`);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: '复制文字' }).click();
  await expect(page.locator('.dc-toast')).toHaveText('已复制');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  sql(`delete from public.transfers where code = '${textCode}'`);
});

test('发送 files with a text: both go, and 接收 shows the text above the files', async ({ page }) => {
  await page.goto('/transfer');
  await page.locator('input[type="file"]').setInputFiles([{ name: '名单.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b') }]);
  await page.getByRole('textbox', { name: /^文字/ }).fill('明天带课本');
  await expect(page.getByRole('region', { name: '这次的额度' }).locator('.dc-progress-head'))
    .toHaveText(['文件个数1 / 20', '合计大小1 KB / 200 MB', '文字5 / 10,000 字']);
  await page.getByRole('button', { name: '上传 1 个文件' }).click();
  await expect(pickup(page)).toHaveText(/^\d{4}$/);
  const both = (await pickup(page).textContent())!;
  await expect(page.getByRole('list', { name: '这次发出的内容' }).locator('.dc-list-item')).toHaveText(['文字5 字', '名单.csv1 KB']);
  await expect(page.getByText('1 个文件，合计 1 KB；文字 5 字')).toBeVisible();
  await page.goto(`/transfer?code=${both}`);
  await expect(page.locator('.dc-transfer-text')).toHaveText('明天带课本');
  await expect(page.getByRole('heading', { name: '文字 5 字' })).toBeVisible();
  await expect(page.getByRole('list', { name: '文件' }).locator('.dc-file-name')).toHaveText(['名单.csv']);
  await expect(page.getByText('1 个文件，合计 1 KB；文字 5 字')).toBeVisible();
  // 后台 sees only how long the text is.
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/transfers');
  const row = page.getByRole('list', { name: '未到期的取件' }).locator('.dc-list-item').filter({ hasText: '名单.csv' });
  await expect(row).toContainText('1 个文件 · 1 KB · 文字 5 字');
  await expect(row).not.toContainText('明天带课本');
  await row.getByRole('button', { name: '删除' }).click();
  await expect(page.locator('.dc-sheet-title')).toHaveText('删除这 1 个文件和文字？');
  await expect(page.locator('.dc-sheet-text')).toHaveText('删除后取件码立即失效，内容不能恢复。');
  await page.getByRole('button', { name: '取消' }).click();
  sql(`delete from public.transfers where code = '${both}'`);
});

test('发送 a text over 10,000 characters: the field and its bar turn red, and nothing can be sent', async ({ page }) => {
  await page.goto('/transfer');
  const field = page.getByRole('textbox', { name: /^文字/ });
  await field.fill('字'.repeat(10_234));
  const label = page.locator('.dc-field').filter({ has: field });
  await expect(label).toHaveClass(/is-error/);
  await expect(page.locator('#send-text-hint')).toHaveText('超出 234 字，一次至多 10,000 字，请删去一些或分几次发送。10,234 / 10,000 字');
  const bar = page.getByRole('region', { name: '这次的额度' }).locator('.dc-progress');
  await expect(bar).toHaveCount(1);
  await expect(bar).toHaveClass(/is-danger/);
  await expect(bar.locator('.dc-caption')).toHaveText('超出 234 字，请删去一些文字。');
  await expect(page.locator('.dc-notice-danger')).toContainText('文字太长这次写了 10,234 字，一次至多 10,000 字，请分几次发送。');
  await expect(page.getByRole('button', { name: '发送文字' })).toBeDisabled();
  // Exactly 10,000 can go.
  await field.fill('字'.repeat(10_000));
  await expect(label).not.toHaveClass(/is-error/);
  await expect(page.locator('.dc-notice-danger')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '发送文字' })).toBeEnabled();
});

test('后台「文件」lists the pickup without its code and deletes it with a reason', async ({ page }) => {
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/transfers');
  await expect(page.getByRole('heading', { name: '文件传输' })).toBeVisible();
  await expect(page.locator('.dc-caption')).toHaveText('未到期的取件 1 次，合计 1 KB，上限 5 GB。');
  const row = page.getByRole('list', { name: '未到期的取件' }).locator('.dc-list-item');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('2 个文件 · 1 KB');
  await expect(row).toContainText('报告.txt、empty.bin');
  // A pickup of files of different types: the plain file icon.
  await expect(row.locator('.dc-list-icon svg')).toHaveAttribute('data-icon', 'file');
  await expect(row).not.toContainText(code);
  await row.getByRole('button', { name: '删除' }).click();
  const sheet = page.locator('.dc-sheet');
  await expect(sheet.locator('.dc-sheet-title')).toHaveText('删除这 2 个文件？');
  await sheet.getByRole('button', { name: '确认删除' }).click();
  await expect(sheet.locator('.dc-field-hint')).toHaveText('请写明删除的原因');
  await sheet.getByLabel('原因').fill('发错了文件');
  await sheet.getByRole('button', { name: '确认删除' }).click();
  await expect(page.locator('.dc-toast')).toHaveText('已删除');
  await expect(page.getByText('没有未到期的取件')).toBeVisible();
  // The log keeps it under 文件传输.
  await page.goto('/admin/audit');
  await expect(page.getByText('提前删除文件传输').first()).toBeVisible();
  // The code no longer opens.
  await page.goto(`/transfer?code=${code}`);
  await expect(page.locator('.dc-notice-danger')).toContainText('取件码不对或已过期');
});

test('the nav has 文件 after 日志 for the bank admin', async ({ page }) => {
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  const nav = page.getByRole('navigation', { name: '主导航' }).getByRole('link');
  await expect(nav.filter({ hasText: /^(参数|日志|文件|我的)$/ })).toHaveText(['参数', '日志', '文件', '我的']);
});

test.describe(() => {
  test.use({ serviceWorkers: 'block' }); // page.route sees the app's own requests only
  const second = (url: URL) => url.pathname.includes('/upload/sign/') && url.pathname.endsWith('/2');
  const list = (page: Page) => page.getByRole('list', { name: '要发送的文件' }).locator('.dc-list-item');

  test('发送: a file that failed can be removed, and the rest go as a new send', async ({ page }) => {
    await page.route(second, (route) => route.abort());
    await page.goto('/transfer');
    await page.locator('input[type="file"]').setInputFiles([
      { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') },
      { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from('b') },
    ]);
    await page.getByRole('button', { name: '上传 2 个文件' }).click();
    await expect(page.locator('.dc-notice-danger')).toContainText('没有传完');
    await expect(list(page)).toHaveText(['a.txt1 KB已上传', 'b.txt1 KB · 没有传完重试']);
    await expect(page.getByRole('button', { name: '重试未传完的' })).toBeEnabled();
    await page.getByRole('button', { name: '移除 b.txt' }).click();
    // The send no longer holds these files: the rest wait for a new one, and files can be added again.
    await expect(list(page)).toHaveText(['a.txt1 KB']);
    await expect(page.getByRole('button', { name: '选择文件' })).toBeEnabled();
    await page.getByRole('button', { name: '上传 1 个文件' }).click();
    await expect(pickup(page)).toHaveText(/^\d{4}$/);
    await expect(page.getByRole('list', { name: '这次发出的内容' }).locator('.dc-file-name')).toHaveText(['a.txt']);
  });

  test('发送: a send past its 2 hours starts over with the same files', async ({ page }) => {
    let fail = true;
    await page.route((url) => url.pathname.includes('/upload/sign/'), (route) => (fail ? route.abort() : route.continue()));
    await page.goto('/transfer');
    await page.locator('input[type="file"]').setInputFiles([{ name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from('c') }]);
    await page.getByRole('button', { name: '上传 1 个文件' }).click();
    await expect(list(page)).toHaveText(['c.txt1 KB · 没有传完重试']);
    sql(`update public.transfers set created_at = now() - interval '3 hours' where code is null`);
    fail = false;
    await page.getByRole('button', { name: '重试未传完的' }).click();
    await expect(page.locator('.dc-notice-danger')).toContainText('这次发送已失效，请重新选择文件。');
    await expect(list(page)).toHaveText(['c.txt1 KB']);
    await expect(page.getByRole('button', { name: '选择文件' })).toBeEnabled();
    await page.getByRole('button', { name: '上传 1 个文件' }).click();
    await expect(pickup(page)).toHaveText(/^\d{4}$/);
  });
});
