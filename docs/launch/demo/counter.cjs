// 柜台演示的操作脚本，由 record.sh 调用。节奏按真人操作放慢，每段开头结尾各停约 1 秒便于剪辑。
// 画面用 CDP 截屏流采集：Playwright 自带录像只按 CSS 像素录；截屏流要配合 --force-device-scale-factor=2 才出 2 倍像素帧。
// 每次点击记下时间和位置（CSS 像素），写进 <段名>.json，由 Remotion 合成在平板画面上画点击标记；
// 按键、办理成功和不能办理的时刻记为 cues，合成时配上音效。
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
  const taps = [];
  const cues = [];
  const cue = (sound) => cues.push({ at: Date.now() / 1000, sound });
  // 逐字输入，每个按键记一次按键音。
  const type = async (text, delay) => {
    for (const ch of text) {
      cue('key');
      await page.keyboard.type(ch);
      await pause(page, delay);
    }
  };
  // 目标不在画面里时，先像手指上滑那样平滑滚动（约 0.7 秒），滑动轨迹记为 swipe；再点在元素中心，按下与抬起之间停一下。
  const swipes = [];
  const scrollTo = async (locator) => {
    const handle = await locator.elementHandle();
    const move = await handle.evaluate((el, view) => {
      const r = el.getBoundingClientRect();
      if (r.top >= 0 && r.bottom <= view.height) return null;
      let box = el.parentElement;
      while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      box ??= document.scrollingElement;
      const want = r.top + r.height / 2 - view.height * 0.6;
      const from = box.scrollTop;
      const to = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, from + want));
      const ms = 700;
      const start = performance.now();
      const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
      return new Promise((done) => {
        const step = (now) => {
          const k = Math.min(1, (now - start) / ms);
          box.scrollTop = from + (to - from) * ease(k);
          if (k < 1) requestAnimationFrame(step);
          else done({ dy: to - from, ms });
        };
        requestAnimationFrame(step);
      });
    }, VIEW);
    if (!move || !move.dy) return;
    const x = VIEW.width * 0.62;
    const y0 = move.dy > 0 ? VIEW.height * 0.78 : VIEW.height * 0.3;
    const y1 = Math.max(VIEW.height * 0.15, Math.min(VIEW.height * 0.9, y0 - move.dy));
    swipes.push({ at: Date.now() / 1000 - move.ms / 1000, ms: move.ms, x: Math.round(x), y0: Math.round(y0), y1: Math.round(y1) });
    await pause(page, 350);
  };
  const tap = async (locator) => {
    await scrollTo(locator);
    const b = await locator.boundingBox();
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    taps.push({ at: Date.now() / 1000, x: Math.round(x), y: Math.round(y) });
    await page.mouse.move(x, y);
    await page.mouse.down();
    await pause(page, 90);
    await page.mouse.up();
  };
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `${String(frames.length).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(data, 'base64'));
    frames.push([file, metadata.timestamp]);
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: VIEW.width * 2, maxHeight: VIEW.height * 2 });
  await pause(page, 1200);
  await act(page, tap, type, cue);
  await pause(page, 1500);
  await cdp.send('Page.stopScreencast');
  const end = Date.now() / 1000;
  const list = frames.map(([f, t], i) => `file '${f}'\nduration ${((frames[i + 1]?.[1] ?? end) - t).toFixed(3)}`);
  fs.writeFileSync(path.join(dir, 'frames.txt'), `${list.join('\n')}\nfile '${frames.at(-1)[0]}'\n`);
  const t0 = frames[0][1];
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({
    width: VIEW.width, height: VIEW.height, seconds: +(end - t0).toFixed(3),
    taps: taps.map(({ at, x, y }) => ({ t: +(at - t0).toFixed(3), x, y })),
    cues: cues.map(({ at, sound }) => ({ t: +(at - t0).toFixed(3), sound })),
    swipes: swipes.map(({ at, ms, x, y0, y1 }) => ({ t: +(at - t0).toFixed(3), seconds: ms / 1000, x, y0, y1 })),
  }, null, 2));
  await ctx.close();
}

async function find(page, tap, type, query, student) {
  await tap(page.getByRole('searchbox', { name: '搜索学生' }));
  await type(query, 220);
  await pause(page, 700);
  await tap(page.locator('.dc-list-link', { hasText: student }));
  await page.locator('.dc-person-name', { hasText: student }).waitFor();
  await pause(page, 1500);
}

(async () => {
  const browser = await chromium.launch({ args: ['--ignore-certificate-errors', '--force-device-scale-factor=2'] });

  // 存钱：拼音首字母找到张小明，按面额点出 10 元 × 2、5 元 × 1，存入 25 HTB，看结果。
  await clip(browser, 'counter-deposit', async (page, tap, type, cue) => {
    await find(page, tap, type, 'zxm', '张小明');
    for (const face of ['10', '10', '5']) {
      await tap(page.getByLabel(`增加一张 ${face} 元`));
      await pause(page, 650);
    }
    await pause(page, 900);
    await tap(page.getByRole('button', { name: '确认存款 25 HTB' }));
    await pause(page, 1600);
    await tap(page.locator('.dc-sheet').getByRole('button', { name: '确认存款' }));
    await page.locator('.dc-sheet').waitFor({ state: 'detached' });
    cue('success');
    await pause(page, 3500);
  });

  // 取钱：李思远（余额 70）先输入 500，按钮变灰并写明原因；再改成 28，看配钞，确认取款。
  await clip(browser, 'counter-withdraw', async (page, tap, type, cue) => {
    await find(page, tap, type, 'lsy', '李思远');
    await tap(page.locator('.dc-seg label', { hasText: '取款' }));
    await pause(page, 900);
    const amount = page.getByPlaceholder('请输入金额');
    await tap(amount);
    await type('500', 260);
    await page.locator('.dc-field-hint', { hasText: '余额不足' }).waitFor();
    cue('error');
    await pause(page, 2800);
    await tap(amount);
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Backspace');
    await type('28', 260);
    await pause(page, 2600);
    await tap(page.getByRole('button', { name: '确认取款 28 HTB' }));
    await pause(page, 1800);
    await tap(page.locator('.dc-sheet').getByRole('button', { name: '确认取款' }));
    await page.locator('.dc-sheet').waitFor({ state: 'detached' });
    cue('success');
    await pause(page, 3500);
  });

  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
