// Builds docs/handoff/redesign.html → 海豚云视觉重设计交接.pdf.
// Icons and the logo come from design-system/project/assets.
// Run: node docs/handoff/build.mjs   (needs `npm --prefix client install` and Playwright's Chromium)
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../client/node_modules/playwright/index.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));
const ds = `${root}design-system/project`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`file://${here}redesign.html`);


const icons = {};
for (const f of readdirSync(`${ds}/assets/Icons`).filter((f) => f.endsWith('.svg')))
  icons[f.slice(0, -4)] = readFileSync(`${ds}/assets/Icons/${f}`, 'utf8')
    .replace(/<!--.*?-->\s*/s, '')
    .replace(/ width="48" height="48"/, '')
    .replace(/stroke="#[0-9a-f]+"/gi, 'stroke="currentColor"')
    .replace('<svg ', '<svg class="dc-icon" aria-hidden="true" ');

const problems = await page.evaluate((icons) => {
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
}, icons);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);
if (process.env.PREVIEW_DIR)
  for (const [i, p] of (await page.locator('.page').all()).entries()) await p.screenshot({ path: `${process.env.PREVIEW_DIR}/p${String(i + 1).padStart(2, '0')}.png` });
await page.pdf({ path: `${here}海豚云视觉重设计交接.pdf`, preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
console.log(`海豚云视觉重设计交接.pdf: ${await page.locator('.page').count()} pages`);
await browser.close();
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
