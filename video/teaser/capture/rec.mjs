// Records real Dolphin Cloud screens: a CDP screencast of a Playwright page (about 60 frames a second while the page
// moves), encoded to a 60 fps clip with the times of the marked moments, so the teaser can lock each moment to its beat.
// Actions are scheduled on the music's beats (r.at), so a clip plays at 1x on the grid with one anchor.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const require = createRequire(path.resolve(import.meta.dirname, '../../../client/package.json'));
export const { chromium, devices } = require('@playwright/test');

export const BASE = process.env.BASE;
export const BEAT = 60 / 125; // 0.48 s
// Recorded in slow motion: the page runs at 1/SLOW speed (CSS animations and transitions through CDP
// Animation.setPlaybackRate, its scripts' clock through timeShim), every action is spaced SLOW times wider, and the clip
// is sped back up by SLOW. The screencast's 60 frames a second, a little uneven, so become about 120 of the clip's
// time, and each 60 fps frame of the clip takes the one on screen at its moment.
const SLOW = Number(process.env.SLOW ?? 2);
const OUT = path.resolve(import.meta.dirname, '../public/clips');
const TMP = process.env.TMPDIR_REC ?? path.join(os.tmpdir(), 'dolphin-teaser-frames');
fs.mkdirSync(OUT, { recursive: true });

// 理财 is the feature the teaser keeps for the launch: every place that names it is blurred in the page itself, so the
// blur moves with the page. The rate board's 理财 panel is blurred whole.
function maskWealth() {
  const style = document.createElement('style');
  style.textContent = `.tz-mask { filter: blur(9px) !important; } .tz-mask-panel > * { filter: blur(26px) !important; }`;
  const apply = () => {
    if (!document.body) return;
    if (!style.isConnected) document.head.append(style);
    document.querySelectorAll('.dc-board-panel.is-wealth').forEach((p) => p.classList.add('tz-mask-panel'));
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      if (!n.data.includes('理财')) continue;
      const el = n.parentElement;
      if (!el || el.closest('.tz-mask, .tz-mask-panel')) continue;
      // A label of its own (理财 and its value on a row) blurs its short row; words inside a sentence blur alone.
      const row = el.textContent.trim().startsWith('理财') ? el.closest('li, tr, .dc-row, .dc-kv, dl > div') : null;
      (row && row.textContent.length < 40 ? row : el).classList.add('tz-mask');
    }
  };
  // Once per batch of changes, before the next paint.
  let queued = false;
  const kick = () => { if (!queued) { queued = true; queueMicrotask(() => { queued = false; apply(); }); } };
  new MutationObserver(kick).observe(document, { subtree: true, childList: true, characterData: true });
  document.addEventListener('DOMContentLoaded', apply);
}

// The page's own clock, for slow motion: performance.now, Date.now, requestAnimationFrame's time and the timers run at
// window.__setTimeRate(r) times real speed (1 outside a recording), continuous across a change of rate.
function timeShim() {
  const realNow = performance.now.bind(performance), realDate = Date.now;
  let rate = 1, real0 = realNow(), page0 = real0, realD0 = realDate(), pageD0 = realD0;
  const now = () => page0 + (realNow() - real0) * rate;
  const date = () => Math.round(pageD0 + (realDate() - realD0) * rate);
  window.__setTimeRate = (r) => { page0 = now(); real0 = realNow(); pageD0 = date(); realD0 = realDate(); rate = r; };
  performance.now = now;
  Date.now = date;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf(() => cb(now()));
  const st = window.setTimeout.bind(window), si = window.setInterval.bind(window);
  window.setTimeout = (fn, ms = 0, ...a) => st(fn, ms / rate, ...a);
  window.setInterval = (fn, ms = 0, ...a) => si(fn, ms / rate, ...a);
}

let browser;
export async function open(opts = {}) {
  browser ??= await chromium.launch({ args: ['--ignore-certificate-errors', '--hide-scrollbars', '--force-color-profile=srgb'] });
  const device = opts.phone ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } } : {};
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', baseURL: BASE, ...device,
    ...(opts.phone ? {} : { viewport: { width: opts.w ?? 1180, height: opts.h ?? 820 }, deviceScaleFactor: opts.dpr ?? 2 }),
  });
  await ctx.addInitScript(maskWealth);
  await ctx.addInitScript(timeShim);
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

// Records `fn(page, r)` into clips/<name>.mp4 and clips/<name>.json. r.start() marks beat 0 ('zero'); r.at(n) waits
// for beat n after it; r.tap(locator) presses (a mark with the place); r.scroll(y, s) scrolls with an ease-in-out.
// Every duration given to r is in the clip's time; the recording takes SLOW times as long.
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
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW });
  await page.evaluate((r) => window.__setTimeRate(r), 1 / SLOW);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: Math.round(vp.width * dpr), maxHeight: Math.round(vp.height * dpr), everyNthFrame: 1 });
  const marks = [];
  let zero = Date.now() / 1000;
  const r = {
    mark: (label, extra = {}) => { marks.push({ label, t: Date.now() / 1000, ...extra }); },
    wait: (ms) => page.waitForTimeout(ms * SLOW),
    start() { zero = Date.now() / 1000; r.mark('zero'); },
    async at(beat) {
      const ms = (zero + beat * BEAT * SLOW) * 1000 - Date.now();
      if (ms < -40 * SLOW) console.warn(`${name}: beat ${beat} is ${(-ms / SLOW).toFixed(0)} ms late`);
      if (ms > 0) await page.waitForTimeout(ms);
    },
    async tap(locator, label, hold = 120) {
      const b = await locator.boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.mouse.move(x, y);
      r.mark(label ?? 'tap', { x: x / vp.width, y: y / vp.height, tap: true });
      await page.mouse.down();
      await page.waitForTimeout(hold * SLOW);
      await page.mouse.up();
    },
    // Scrolls smoothly until the element is in view with a margin (no scroll when it already is).
    async reveal(locator, seconds = 0.9, margin = 120) {
      const b = await locator.boundingBox();
      const y = await page.evaluate(() => scrollY);
      let to = y;
      if (b.y + b.height > vp.height - margin) to = y + b.y + b.height - vp.height + margin;
      else if (b.y < margin) to = y + b.y - margin;
      if (to !== y) await r.scroll(Math.max(0, to), seconds);
    },
    async key(text) { await page.keyboard.type(text); },
    async scroll(y, seconds, el = null) {
      await page.evaluate(([y, d, sel]) => new Promise((done) => {
        const box = sel ? document.querySelector(sel) : null;
        const get = () => (box ? box.scrollTop : scrollY), set = (v) => (box ? box.scrollTo(0, v) : scrollTo(0, v));
        const y0 = get(), t0 = performance.now();
        const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
        const step = (now) => { const p = Math.min(1, (now - t0) / (d * 1000)); set(y0 + (y - y0) * ease(p)); p < 1 ? requestAnimationFrame(step) : done(); };
        requestAnimationFrame(step);
      }), [y, seconds, el]); // in the page's clock, slowed while recording
    },
  };
  await page.waitForTimeout(300 * SLOW);
  await fn(page, r);
  await page.waitForTimeout(500 * SLOW);
  const tEnd = Date.now() / 1000;
  await cdp.send('Page.stopScreencast');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
  await page.evaluate(() => window.__setTimeRate(1));
  frames.sort((a, b) => a.t - b.t);
  const start = frames[0].t;
  // Frame timestamps use the same wall clock as Date.now() here (both seconds since the epoch). Each 60 fps frame of the
  // clip takes the screencast frame on screen at its moment, linked into a numbered sequence for ffmpeg.
  frames.forEach((f, i) => fs.writeFileSync(path.join(dir, `f${i}.jpg`), Buffer.from(f.data, 'base64')));
  const count = Math.floor(((tEnd - start) / SLOW) * 60);
  for (let k = 0, i = 0; k < count; k++) {
    const t = start + (k / 60) * SLOW;
    while (i + 1 < frames.length && frames[i + 1].t <= t) i++;
    fs.linkSync(path.join(dir, `f${i}.jpg`), path.join(dir, `${String(k).padStart(5, '0')}.jpg`));
  }
  const W = Math.round(vp.width * dpr) & ~1, H = Math.round(vp.height * dpr) & ~1;
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '60', '-i', path.join(dir, '%05d.jpg'),
    '-vf', `scale=${W}:${H}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '12',
    '-movflags', '+faststart', path.join(OUT, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  const meta = { name, width: vp.width, height: vp.height, dpr, duration: (tEnd - start) / SLOW, frames: frames.length,
    marks: marks.map((m) => ({ ...m, t: +((m.t - start) / SLOW).toFixed(3) })) };
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(meta, null, 1));
  console.log(name, `${frames.length} screencast frames, ${meta.duration.toFixed(2)}s`, meta.marks.map((m) => `${m.label}@${m.t}`).join(' '));
  return meta;
}
