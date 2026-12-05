// Records real Dolphin Cloud screens: a CDP screencast of a Playwright page, encoded to a 60 fps clip with the times
// of the marked moments (taps, results), so the teaser can lock each moment to its beat.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire('/Users/huang/Desktop/Project/DolphinCloud/client/package.json');
export const { chromium, devices } = require('@playwright/test');

export const BASE = process.env.BASE;
const OUT = path.resolve(import.meta.dirname, '../public/clips');
const TMP = process.env.TMPDIR_REC ?? '/private/tmp/claude-501/s/770340085632/scratchpad/frames';
fs.mkdirSync(OUT, { recursive: true });

let browser;
export async function open(opts = {}) {
  browser ??= await chromium.launch({ args: ['--ignore-certificate-errors', '--hide-scrollbars', '--force-color-profile=srgb'] });
  const device = opts.phone ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } } : {};
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', baseURL: BASE, ...device,
    ...(opts.phone ? {} : { viewport: { width: opts.w ?? 1180, height: opts.h ?? 820 }, deviceScaleFactor: opts.dpr ?? 2 }),
  });
  const page = await ctx.newPage();
  return { ctx, page };
}
export const close = () => browser?.close();

export async function signIn(page, kind, id) {
  await page.goto('/login?add=1');
  await page.locator('.dc-seg label', { hasText: kind }).click();
  await page.getByPlaceholder(kind === '学生' ? '请输入学号' : '请输入账号').fill(id);
  await page.getByPlaceholder('请输入密码').fill('a12345678');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  await page.waitForTimeout(1200);
}

// Records `fn(page, r)` into clips/<name>.mp4 and clips/<name>.json; r.mark(label) notes a moment, r.tap(locator) presses.
export async function record(name, page, fn) {
  const dir = path.join(TMP, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const vp = page.viewportSize();
  const dpr = await page.evaluate(() => devicePixelRatio);
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    frames.push({ t: metadata.timestamp, data });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: Math.round(vp.width * dpr), maxHeight: Math.round(vp.height * dpr), everyNthFrame: 1 });
  // A frame now, so the clip starts at once; small scroll nudges force paints.
  await page.evaluate(() => { document.body.style.outline = '0px solid transparent'; });
  const t0 = Date.now() / 1000;
  const marks = [];
  const r = {
    mark: (label, extra = {}) => { marks.push({ label, t: Date.now() / 1000, ...extra }); },
    wait: (ms) => page.waitForTimeout(ms),
    async tap(locator, label, hold = 130) {
      await locator.scrollIntoViewIfNeeded();
      const b = await locator.boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.mouse.move(x, y, { steps: 4 });
      r.mark(label ?? 'tap', { x: x / vp.width, y: y / vp.height, tap: true });
      await page.mouse.down();
      await page.waitForTimeout(hold);
      await page.mouse.up();
    },
    async type(locator, text, delay = 110) { await locator.click(); await locator.pressSequentially(text, { delay }); },
  };
  await page.waitForTimeout(400);
  await fn(page, r);
  await page.waitForTimeout(600);
  const tEnd = Date.now() / 1000;
  await cdp.send('Page.stopScreencast');
  frames.sort((a, b) => a.t - b.t);
  const start = frames[0].t;
  // Frame timestamps use the same wall clock as Date.now() here (both seconds since the epoch).
  const list = [];
  frames.forEach((f, i) => {
    const file = path.join(dir, `${String(i).padStart(5, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    const next = i + 1 < frames.length ? frames[i + 1].t : tEnd;
    list.push(`file '${file}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}`);
  });
  list.push(`file '${path.join(dir, `${String(frames.length - 1).padStart(5, '0')}.jpg`)}'`);
  fs.writeFileSync(path.join(dir, 'list.txt'), list.join('\n'));
  const W = Math.round(vp.width * dpr) & ~1, H = Math.round(vp.height * dpr) & ~1;
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'),
    '-vf', `scale=${W}:${H}:flags=lanczos,fps=60,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '12',
    '-movflags', '+faststart', path.join(OUT, `${name}.mp4`)]);
  const meta = { name, width: vp.width, height: vp.height, dpr, duration: tEnd - start, frames: frames.length,
    marks: marks.map((m) => ({ ...m, t: +(m.t - start).toFixed(3) })) };
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(meta, null, 1));
  console.log(name, `${frames.length} frames, ${meta.duration.toFixed(2)}s`, meta.marks.map((m) => `${m.label}@${m.t}`).join(' '));
  void t0;
  return meta;
}
