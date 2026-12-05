// The recordings of docs/video/TEASER-SCRIPT.md, each a single connected action at 1x on the beat grid (r.at counts
// beats of 0.48 s from r.start()). Run in this order: each scene leaves the data the next one expects.
import { open, close, signIn, record } from './rec.mjs';

const confirm = (page, name) => page.locator('.dc-sheet').getByRole('button', { name });
const pick = (page, name) => page.locator('.dc-seg label', { hasText: name });
const receipt = (page) => page.locator('aside[aria-label="办理单"]');
const nav = (page, name) => page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name, exact: true }).first();
const settled = async (page) => { await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500); };
const phone = { phone: true };
const IPAD = { w: 1180, h: 820 };
const DESK = { w: 1440, h: 900 };
const STILLS = `${import.meta.dirname}/../public/clips`;

async function staff(id, opts = IPAD) {
  const { ctx, page } = await open(opts);
  await signIn(page, '工作人员', id);
  return { ctx, page };
}
async function counterWith(name, q) {
  const { ctx, page } = await staff('teller01');
  await page.goto('/counter');
  await page.getByRole('searchbox', { name: '搜索学生' }).fill(q);
  await page.locator('.dc-list-link', { hasText: name }).click();
  await page.locator('.dc-person-name').waitFor();
  await settled(page);
  return { ctx, page };
}
async function endBusiness(page) {
  await receipt(page).getByRole('button', { name: /^结束办理/ }).click();
  await confirm(page, '结束办理').click();
  await page.waitForTimeout(800);
}
const amountOf = (page) => page.getByPlaceholder('请输入金额');
const top = (locator, offset) => locator.evaluate((el, o) => el.getBoundingClientRect().top + scrollY - o, offset);

const scenes = {
  // Chapter 2, bars 6–16: a deposit and a withdrawal, then an exchange and its reversal, for one student at the counter.
  async counter() {
    const { ctx, page } = await counterWith('陈一诺', 'cyn');
    await record('deposit', page, async (page, r) => {
      r.start();
      for (const [beat, f] of [[2, 10], [3, 10], [4, 10], [5, 5]]) { await r.at(beat); await r.tap(page.getByLabel(`增加一张 ${f} 元`), `face${f}`); }
      await r.at(7); await r.tap(page.getByRole('button', { name: '确认存款 35 HTB' }), 'submit');
      await page.locator('.dc-sheet').waitFor();
      await r.at(8); await r.tap(confirm(page, '确认存款'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' }); r.mark('done');
      await r.at(16.5);
    });
    const amount = amountOf(page);
    await record('withdraw', page, async (page, r) => {
      r.start();
      await r.at(0.5); await r.tap(pick(page, '取款'), 'tab');
      await amount.waitFor(); await amount.focus();
      await r.at(2); await r.key('5');
      await r.at(2.5); await r.key('0'); r.mark('payout');
      await r.at(4.5); await r.key('0');
      await r.at(5); await r.key('0'); r.mark('over');
      await r.at(9); await amount.press('Backspace');
      await r.at(9.5); await amount.press('Backspace'); r.mark('back');
      await r.at(12.5);
    });
    await amount.fill('');
    await endBusiness(page);
    await ctx.close();
  },
  async exchange() {
    const { ctx, page } = await counterWith('陈一诺', 'cyn');
    await record('exchange', page, async (page, r) => {
      r.start();
      const tile = page.locator('.dc-tile', { hasText: '海豚玩偶' });
      const submit = page.getByRole('button', { name: '确认兑换 30 HTB' });
      await r.at(0.5); await r.tap(pick(page, '兑换'), 'tab');
      await tile.waitFor();
      await r.at(1.5); r.mark('scroll'); await r.reveal(tile, 0.8, 260);
      await r.at(3.5); await r.tap(tile, 'tile');
      await submit.waitFor(); await r.at(4.25); await r.reveal(submit, 0.5);
      await r.at(5.5); await r.tap(submit, 'submit');
      await page.locator('.dc-sheet').waitFor();
      await r.at(6.5); await r.tap(confirm(page, '确认兑换'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' }); r.mark('done');
      const reverse = receipt(page).getByRole('button', { name: /^冲正兑换 海豚玩偶/ });
      await r.at(8); await r.reveal(reverse, 0.9, 200);
      await r.at(10); await r.tap(reverse, 'reverse');
      await page.locator('.dc-sheet').waitFor();
      await r.at(11); await r.tap(page.locator('.dc-sheet .dc-check', { hasText: '业务选错' }), 'reason');
      await r.at(12); await r.tap(confirm(page, '确认冲正'), 'confirm2');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' }); r.mark('reversed');
      await r.at(17);
    });
    await endBusiness(page);
    await ctx.close();
  },

  // Chapter 4, bars 36–37: the term deposit's five terms, 48 周 picked on beat 3.
  async term() {
    const { ctx, page } = await counterWith('陈一诺', 'cyn');
    await pick(page, '定期').click();
    await amountOf(page).fill('200');
    await settled(page);
    const term = (w) => page.getByRole('radiogroup', { name: '存期' }).locator('.dc-choice').filter({ hasText: new RegExp(`^${w} 周`) }).first();
    await record('term', page, async (page, r) => {
      r.start();
      await r.at(1); await r.tap(term(12), 'w12');
      await r.at(2); await r.tap(term(48), 'w48');
      await r.at(8.5);
    });
    await ctx.close();
  },

  // Chapter 3, bars 18–21: the account on three screens; on the phone the four colours of the recent business.
  async home() {
    for (const [name, opts] of [['home-desktop', DESK], ['home-ipad', IPAD], ['home-phone', phone]]) {
      const { ctx, page } = await open(opts);
      await signIn(page, '学生', '20260001');
      await page.goto('/student'); await settled(page);
      await record(name, page, async (page, r) => {
        r.start();
        if (name === 'home-phone') {
          const y = await top(page.locator('.dc-txns').first(), 150);
          await r.at(8.5); r.mark('scroll'); await r.scroll(y, 2.6);
        }
        await r.at(16.5);
      });
      await ctx.close();
    }
  },
  // Chapter 4, bars 34–35 and 39–40: this week's interest, and the credit gauge.
  async student() {
    const { ctx, page } = await open(phone);
    await signIn(page, '学生', '20260001');
    await page.goto('/student/interest'); await settled(page);
    await record('interest', page, async (page, r) => {
      r.start();
      const y = await top(page.locator('.dc-list-head').first(), 110);
      await r.at(2); r.mark('scroll'); await r.scroll(y, 2.4);
      await r.at(8.5);
    });
    await page.goto('/student'); await settled(page);
    await record('credit', page, async (page, r) => {
      r.start();
      await r.at(0.5); await r.tap(nav(page, '信用'), 'nav');
      await r.at(8.5);
    });
    await ctx.close();
    const desk = await open(DESK);
    await signIn(desk.page, '学生', '20260001');
    await desk.page.goto('/student/ranking'); await settled(desk.page);
    await desk.page.screenshot({ path: `${STILLS}/st-ranking.png` });
    await desk.ctx.close();
  },

  // Chapter 3, bars 22–25: the 存折 opens on beat 3 and prints what is new.
  async book() {
    const { ctx, page } = await open(IPAD);
    await page.goto('/book'); await settled(page);
    const cover = page.getByRole('form', { name: '打开存折' });
    await cover.getByPlaceholder('学号').fill('20260001');
    await cover.getByPlaceholder('密码').fill('a12345678');
    await page.waitForTimeout(500);
    await record('book', page, async (page, r) => {
      r.start();
      await r.at(2); await r.tap(cover.getByRole('button', { name: '打开存折' }), 'open');
      await page.locator('.dc-book-open').waitFor(); r.mark('opened');
      await r.at(16.5);
    });
    await ctx.close();
  },

  // Chapter 3, bars 27–32: the rate board (理财 blurred), and a pickup code sent and then taken with 取件.
  async board() {
    const { ctx, page } = await open({ w: 1920, h: 1080 });
    await page.goto('/board'); await settled(page);
    await record('board', page, async (page, r) => { r.start(); await r.at(12.5); });
    await ctx.close();
  },
  async transfer() {
    const { ctx, page } = await open(DESK);
    await page.goto('/transfer'); await settled(page);
    let code;
    await record('transfer-send', page, async (page, r) => {
      r.start();
      await r.at(0.5);
      await page.locator('input[type="file"]').setInputFiles([
        { name: '海豚银行 11 月报表.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(320_000, 1) },
        { name: '班级活动照片.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(860_000, 2) }]);
      r.mark('added');
      const upload = page.getByRole('button', { name: /^上传 2 个文件/ });
      await r.at(1.25); await r.reveal(upload, 0.6);
      await r.at(2.5); await r.tap(upload, 'upload');
      await page.locator('.dc-pickup-code').waitFor(); r.mark('code');
      code = (await page.locator('.dc-pickup-code').textContent()).trim();
      await r.at(8.5);
    });
    const other = await open(DESK);
    await other.page.goto('/transfer'); await settled(other.page);
    await other.page.getByRole('tab', { name: '接收' }).click(); await other.page.waitForTimeout(800);
    await record('transfer-get', other.page, async (p, r) => {
      r.start();
      await r.at(0.25); await r.tap(p.getByRole('group', { name: '取件码' }).locator('input').first(), 'box');
      for (const [i, ch] of [...code].entries()) { await r.at(0.75 + i * 0.5); await r.key(ch); }
      r.mark('typed');
      await r.at(3); await r.tap(p.getByRole('button', { name: '取件', exact: true }), 'take');
      await r.at(6.5);
    });
    await other.ctx.close(); await ctx.close();
  },

  // Chapter 4, bars 41–42: 12 periods picked, the repayment schedule read, the loan made at the counter.
  async loan() {
    const { ctx, page } = await counterWith('张小明', 'zxm');
    await pick(page, '贷款').click();
    await amountOf(page).fill('200');
    await page.getByPlaceholder('例如：买文具').fill('买画具');
    await settled(page);
    const periods = page.getByRole('group', { name: '期数' });
    await page.evaluate((y) => scrollTo(0, y), await top(periods, 330));
    await page.waitForTimeout(600);
    await record('loan', page, async (page, r) => {
      r.start();
      const lend = page.locator('.dc-actions').getByRole('button', { name: '放款', exact: true });
      await r.at(0.5); await r.tap(periods.locator('label', { hasText: /^12 期$/ }), 'periods');
      await r.at(1.75); r.mark('scroll'); await r.reveal(lend, 1.4, 60);
      await r.at(4.5); await r.tap(lend, 'submit');
      await page.locator('.dc-sheet').waitFor();
      await r.at(5.5); await r.tap(confirm(page, '确认放款'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' }); r.mark('done');
      await r.at(9);
    });
    await endBusiness(page);
    await ctx.close();
  },

  // Chapter 4, bars 44–47: 总览 with its cash and 12 weeks, then a risk alert marked as seen.
  async admin() {
    const { ctx, page } = await staff('admin', DESK);
    // Each page once first, so its code is loaded and no blank frame shows while it loads.
    for (const path of ['/admin', '/admin/alerts']) { await page.goto(path); await settled(page); }
    await page.locator('.dc-list-link', { hasText: '库存不足' }).first().click(); await settled(page);
    await page.goto('/admin/me'); await settled(page);
    await record('dashboard', page, async (page, r) => {
      r.start();
      await r.tap(nav(page, '总览'), 'nav');
      await r.at(8.5);
    });
    await record('alerts', page, async (page, r) => {
      r.start();
      await r.at(0.5); await r.tap(nav(page, '风险'), 'nav');
      await r.at(2.5); await r.tap(page.locator('.dc-list-link', { hasText: '库存不足' }).first(), 'open');
      await r.at(5); await r.tap(page.locator('.dc-actions').getByRole('button', { name: '已查看' }), 'seen');
      await page.waitForURL(/\/admin\/alerts$/); r.mark('back');
      await r.at(8.5);
    });
    for (const [name, path] of [['st-import', '/admin/students/import'], ['st-audit', '/admin/audit'], ['st-terms', '/admin/terms']]) {
      await page.goto(path); await settled(page);
      await page.screenshot({ path: `${STILLS}/${name}.png` });
    }
    await ctx.close();
  },

  // The rest of the bento (bars 48–50): several roles on one device, and the counter's notes counted at the end of duty.
  async stills() {
    const { ctx, page } = await open(DESK);
    for (const id of ['admin', 'president01', 'accountant01', 'teller01']) {
      await page.goto('/login?add=1');
      await page.locator('.dc-seg label', { hasText: '工作人员' }).click();
      await page.getByPlaceholder('请输入账号').fill(id);
      await page.getByPlaceholder('请输入密码').fill('a12345678');
      await page.locator('label', { hasText: '在此设备保存登录' }).click();
      await page.getByRole('button', { name: '登录', exact: true }).click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'));
      await page.waitForTimeout(1200);
    }
    await page.goto('/login?switch=1'); await settled(page);
    await page.screenshot({ path: `${STILLS}/st-switch.png` });
    await page.goto('/counter/attendance'); await settled(page);
    await page.getByRole('button', { name: '下班', exact: true }).click();
    await page.locator('section[aria-label="点储蓄盒"] .dc-qty').first().waitFor(); await page.waitForTimeout(1200);
    await page.screenshot({ path: `${STILLS}/st-settle.png` });
    await ctx.close();
  },
};

for (const name of process.argv.slice(2)) await scenes[name]();
await close();
