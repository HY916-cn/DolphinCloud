// 柜台演示的操作脚本，由 record.sh 调用。节奏按真人操作放慢，每段开头结尾各停约 1 秒便于剪辑。
// 画面用 CDP 截屏流采集：Playwright 自带录像只按 CSS 像素录；截屏流要配合 --force-device-scale-factor=2 才出 2 倍像素帧。
const { chromium } = require(process.env.PW);
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.DEMO_BASE;
const OUT = process.env.DEMO_OUT;
const VIEW = { width: 1180, height: 820 };
const pause = (page, ms) => page.waitForTimeout(ms);

async function signIn(page) {
  await page.goto('/login?add=1');
  await page.locator('.dc-seg label', { hasText: '工作人员' }).click();
  await page.getByPlaceholder('请输入账号').fill('teller01');
  await page.getByPlaceholder('请输入密码').fill('a12345678');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByRole('searchbox', { name: '搜索学生' }).waitFor();
}

// 登录后才开始采集；截屏流只在画面变化时出帧，每帧持续到下一帧，最后一帧持续到停止，由 ffmpeg 补成 25 fps。
async function clip(browser, name, act) {
  const ctx = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true, viewport: VIEW, deviceScaleFactor: 2, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await signIn(page);
  await pause(page, 800);
  const dir = path.join(OUT, name);
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `${String(frames.length).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(data, 'base64'));
    frames.push([file, metadata.timestamp]);
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: VIEW.width * 2, maxHeight: VIEW.height * 2 });
  await pause(page, 1200);
  await act(page);
  await pause(page, 1500);
  await cdp.send('Page.stopScreencast');
  const end = Date.now() / 1000;
  const list = frames.map(([f, t], i) => `file '${f}'\nduration ${((frames[i + 1]?.[1] ?? end) - t).toFixed(3)}`);
  fs.writeFileSync(path.join(dir, 'frames.txt'), `${list.join('\n')}\nfile '${frames.at(-1)[0]}'\n`);
  await ctx.close();
}

async function find(page, query, student) {
  await page.getByRole('searchbox', { name: '搜索学生' }).click();
  await page.keyboard.type(query, { delay: 220 });
  await pause(page, 700);
  await page.locator('.dc-list-link', { hasText: student }).click();
  await page.locator('.dc-person-name', { hasText: student }).waitFor();
  await pause(page, 1500);
}

(async () => {
  const browser = await chromium.launch({ args: ['--ignore-certificate-errors', '--force-device-scale-factor=2'] });

  // 存钱：拼音首字母找到张小明，按面额点出 10 元 × 2、5 元 × 1，存入 25 HTB，看结果。
  await clip(browser, 'counter-deposit', async (page) => {
    await find(page, 'zxm', '张小明');
    for (const face of ['10', '10', '5']) {
      await page.getByLabel(`增加一张 ${face} 元`).click();
      await pause(page, 650);
    }
    await pause(page, 900);
    await page.getByRole('button', { name: '确认存款 25 HTB' }).click();
    await pause(page, 1600);
    await page.locator('.dc-sheet').getByRole('button', { name: '确认存款' }).click();
    await pause(page, 3500);
  });

  // 取钱：李思远（余额 70）先输入 500，按钮变灰并写明原因；再改成 28，看配钞，确认取款。
  await clip(browser, 'counter-withdraw', async (page) => {
    await find(page, 'lsy', '李思远');
    await page.locator('.dc-seg label', { hasText: '取款' }).click();
    await pause(page, 900);
    const amount = page.getByPlaceholder('请输入金额');
    await amount.click();
    await page.keyboard.type('500', { delay: 260 });
    await pause(page, 2800);
    await amount.fill('');
    await page.keyboard.type('28', { delay: 260 });
    await pause(page, 2600);
    await page.getByRole('button', { name: '确认取款 28 HTB' }).click();
    await pause(page, 1800);
    await page.locator('.dc-sheet').getByRole('button', { name: '确认取款' }).click();
    await pause(page, 3500);
  });

  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
