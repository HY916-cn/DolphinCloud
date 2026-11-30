// Builds docs/handoff/redesign.html → 海豚云视觉重设计交接.pdf.
// Screens come from docs/launch/storyboard; icons and the logo from design-system/project/assets.
// Run: node docs/handoff/build.mjs   (needs `npm --prefix client install` and Playwright's Chromium)
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../client/node_modules/playwright/index.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));
const ds = `${root}design-system/project`;
const board = `${root}docs/launch/storyboard`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`file://${here}redesign.html`);

// storyboard PNGs are 2–4K; re-encode each at most 1800px as JPEG to keep the PDF small
const shots = await page.evaluate(() => [...new Set([...document.querySelectorAll('img[data-shot]')].map((el) => el.dataset.shot))]);
const img = {};
const shooter = await browser.newPage({ viewport: { width: 1600, height: 1600 } });
for (const name of shots) {
  // open the PNG itself (a blank page may not load file:// images) and scale it to 1600px
  await shooter.goto(`file://${board}/${name}.png`);
  // longest side 1800px; the viewport matches the image so tall phone shots are not cut off
  const size = await shooter.locator('img').evaluate((el) => {
    const k = Math.min(1, 1800 / Math.max(el.naturalWidth, el.naturalHeight));
    document.body.style.margin = '0';
    el.style.cssText = `display:block;width:${Math.round(el.naturalWidth * k)}px;height:auto`;
    return { width: Math.round(el.naturalWidth * k), height: Math.round(el.naturalHeight * k) };
  });
  await shooter.setViewportSize(size);
  const buf = await shooter.locator('img').screenshot({ type: 'jpeg', quality: 84 });
  img[name] = `data:image/jpeg;base64,${buf.toString('base64')}`;
}
await shooter.close();

const icons = {};
for (const f of readdirSync(`${ds}/assets/Icons`).filter((f) => f.endsWith('.svg')))
  icons[f.slice(0, -4)] = readFileSync(`${ds}/assets/Icons/${f}`, 'utf8')
    .replace(/<!--.*?-->\s*/s, '')
    .replace(/ width="48" height="48"/, '')
    .replace(/stroke="#[0-9a-f]+"/gi, 'stroke="currentColor"')
    .replace('<svg ', '<svg class="dc-icon" aria-hidden="true" ');

const problems = await page.evaluate(({ img, icons }) => {
  document.querySelectorAll('img[data-shot]').forEach((el) => { el.src = img[el.dataset.shot]; });
  // the icon catalogue must list every icon file
  const listed = new Set([...document.querySelectorAll('#icon-catalogue i[data-icon]')].map((el) => el.dataset.icon));
  const unlisted = Object.keys(icons).filter((n) => !listed.has(n)).map((n) => `icon ${n} not in the catalogue`);
  document.querySelectorAll('i[data-icon]').forEach((el) => { if (icons[el.dataset.icon]) el.outerHTML = icons[el.dataset.icon]; });
  const pages = [...document.querySelectorAll('.page')];
  let chap = document.title;
  let n = 0;
  pages.forEach((p, i) => {
    const opener = p.querySelector('.opener');
    if (opener) {
      n += 1;
      const no = String(n).padStart(2, '0');
      opener.querySelector('.no').textContent = `CHAPTER ${no}`;
      opener.dataset.no = no;
      chap = `${no} ${opener.querySelector('h1').textContent}`;
    }
    p.querySelectorAll('.chap').forEach((c) => { c.textContent = chap; });
    p.querySelectorAll('.pno').forEach((c) => { c.textContent = i + 1; });
  });
  document.querySelectorAll('.toc a[data-ref]').forEach((a) => {
    const t = document.getElementById(a.dataset.ref);
    if (!t) return;
    a.querySelector('.n').textContent = t.dataset.no;
    a.querySelector('.p').textContent = pages.indexOf(t.closest('.page')) + 1;
  });
  return [
    ...pages.flatMap((p, i) => (p.querySelector('.body')?.scrollHeight > p.querySelector('.body')?.clientHeight + 1 ? [`page ${i + 1} overflows by ${p.querySelector('.body').scrollHeight - p.querySelector('.body').clientHeight}px`] : [])),
    ...[...document.querySelectorAll('.toc a[data-ref]')].filter((a) => !a.querySelector('.p').textContent).map((a) => `missing #${a.dataset.ref}`),
    ...[...document.querySelectorAll('i[data-icon]')].map((i) => `missing icon ${i.dataset.icon}`),
    ...unlisted,
  ];
}, { img, icons });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);
if (process.env.PREVIEW_DIR)
  for (const [i, p] of (await page.locator('.page').all()).entries()) await p.screenshot({ path: `${process.env.PREVIEW_DIR}/p${String(i + 1).padStart(2, '0')}.png` });
await page.pdf({ path: `${here}海豚云视觉重设计交接.pdf`, preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
console.log(`海豚云视觉重设计交接.pdf: ${await page.locator('.page').count()} pages`);
await browser.close();
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
