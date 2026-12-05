import { open, close, signIn, record } from './rec.mjs';

const confirm = (page, name) => page.locator('.dc-sheet').getByRole('button', { name });
const pick = (page, name) => page.locator('.dc-seg label', { hasText: name });
const receipt = (page) => page.locator('aside[aria-label="办理单"]');

async function teller() {
  const { ctx, page } = await open();
  await signIn(page, '工作人员', 'teller01');
  await page.goto('/counter');
  await page.getByRole('searchbox', { name: '搜索学生' }).waitFor();
  await page.waitForLoadState('networkidle');
  return { ctx, page };
}
async function find(page, r, q, name) {
  await r.type(page.getByRole('searchbox', { name: '搜索学生' }), q, 160);
  await r.wait(500);
  await r.tap(page.locator('.dc-list-link', { hasText: name }), 'student');
  await page.locator('.dc-person-name').waitFor();
}

const phone = { phone: true };
async function student(opts = phone) {
  const { ctx, page } = await open(opts);
  await signIn(page, '学生', '20260001');
  return { ctx, page };
}
const smooth = (page, y) => page.evaluate((y) => window.scrollTo({ top: y, behavior: 'smooth' }), y);

async function staff(id, opts = { w: 1440, h: 900 }) {
  const { ctx, page } = await open(opts);
  await signIn(page, '工作人员', id);
  return { ctx, page };
}

const scenes = {
  async quick() {
    const { ctx, page } = await teller();
    await record('deposit', page, async (page, r) => {
      await r.wait(500);
      r.mark('typing');
      await r.type(page.getByRole('searchbox', { name: '搜索学生' }), 'zsq', 60);
      await r.wait(250);
      await r.tap(page.locator('.dc-list-link', { hasText: '赵思琪' }), 'student', 110);
      await page.locator('.dc-person-name').waitFor();
      await r.wait(300);
      for (const f of [10, 10, 10, 5]) { await r.tap(page.getByLabel(`增加一张 ${f} 元`), `face${f}`, 100); await r.wait(70); }
      await r.wait(120);
      await r.tap(page.getByRole('button', { name: '确认存款 35 HTB' }), 'submit', 110);
      await page.locator('.dc-sheet').waitFor();
      await r.wait(380);
      await r.tap(confirm(page, '确认存款'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' });
      r.mark('done');
      await r.wait(1800);
    });
    await receipt(page).getByRole('button', { name: /^结束办理/ }).click();
    await confirm(page, '结束办理').click();
    await page.waitForTimeout(800);
    await ctx.close();
  },

  async rates() {
    const { ctx, page } = await staff('president01');
    await page.goto('/admin/rates'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1200);
    await record('rates', page, async (page, r) => {
      await r.wait(800);
      const y = await page.getByRole('heading', { name: '每周历史' }).evaluate((el) => el.getBoundingClientRect().top + scrollY - 40);
      r.mark('scroll'); await smooth(page, y); await r.wait(2600);
    });
    await ctx.close();
  },

  async dash() {
    const { ctx, page } = await staff('admin');
    await page.goto('/admin/me'); await page.waitForLoadState('networkidle');
    await record('dashboard', page, async (page, r) => {
      await r.tap(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '总览', exact: true }), 'nav');
      await r.wait(2200);
      r.mark('scroll'); await smooth(page, 280); await r.wait(2200);
    });
    await ctx.close();
  },
  async stills() {
    const { ctx, page } = await staff('admin');
    for (const [name, path] of [['st-import', '/admin/students/import'], ['st-terms', '/admin/terms'], ['st-audit', '/admin/audit'],
      ['st-reports', '/admin/reports'], ['st-students', '/admin/students'], ['st-products', '/admin/products'], ['st-rates', '/admin/rates'], ['st-credit', '/admin/credit']]) {
      await page.goto(path); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
      await page.screenshot({ path: `${import.meta.dirname}/../public/clips/${name}.png` });
    }
    await ctx.close();
  },

  async roles() {
    const { ctx, page } = await open({ w: 1180, h: 820 });
    for (const id of ['admin', 'president01', 'accountant01']) {
      await page.goto('/login?add=1');
      await page.locator('.dc-seg label', { hasText: '工作人员' }).click();
      await page.getByPlaceholder('请输入账号').fill(id);
      await page.getByPlaceholder('请输入密码').fill('a12345678');
      await page.locator('label', { hasText: '在此设备保存登录' }).click();
      await page.getByRole('button', { name: '登录', exact: true }).click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'));
      await page.waitForTimeout(1500);
    }
    for (const [clip, who] of [['role-pres', '王行长'], ['role-admin', '银行管理员'], ['role-acc', '财务小郑']]) {
      await page.goto('/login?switch=1'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
      await record(clip, page, async (page, r) => {
        await r.wait(400);
        await r.tap(page.getByRole('list', { name: '本机账号' }).locator('.dc-list-link', { hasText: who }), 'pick');
        await page.locator('.dc-sheet').waitFor(); await r.wait(600);
        await r.tap(confirm(page, '是，切换'), 'confirm');
        await page.waitForURL((u) => !u.pathname.startsWith('/login')); r.mark('landed');
        await r.wait(2200);
      });
    }
    await ctx.close();
  },
  async dashboard() {
    const { ctx, page } = await staff('admin');
    await page.goto('/admin/me'); await page.waitForLoadState('networkidle');
    await record('dashboard', page, async (page, r) => {
      await r.tap(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '总览', exact: true }), 'nav');
      await r.wait(2200);
      r.mark('scroll'); await smooth(page, 280); await r.wait(2200);
    });
    await page.goto('/admin/currency/new'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
    await record('currency', page, async (page, r) => {
      await r.wait(300);
      await r.type(page.getByLabel('10 元张数'), '400', 120);
      await r.type(page.getByLabel('5 元张数'), '100', 120);
      await r.wait(400);
      await r.tap(page.locator('.dc-actions').getByRole('button', { name: '登记' }), 'submit');
      await page.locator('.dc-sheet').waitFor(); await r.wait(700);
      await r.tap(confirm(page, '确认登记'), 'confirm');
      await page.waitForURL(/\/admin\/currency$/); r.mark('landed');
      await r.wait(3000);
    });
    await ctx.close();
  },
  async alerts() {
    const { ctx, page } = await staff('admin');
    await page.goto('/admin/me'); await page.waitForLoadState('networkidle');
    await record('alerts', page, async (page, r) => {
      await r.tap(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '风险', exact: true }), 'nav');
      await r.wait(1800);
      await r.tap(page.locator('.dc-list-link', { hasText: '库存不足' }).first(), 'open');
      await r.wait(1400);
      await r.tap(page.locator('.dc-actions').getByRole('button', { name: '已查看' }), 'seen');
      await page.waitForURL(/\/admin\/alerts$/); r.mark('back');
      await r.wait(2000);
    });
    await ctx.close();
    const acc = await staff('accountant01');
    await acc.page.goto('/admin/txns'); await acc.page.waitForLoadState('networkidle'); await acc.page.waitForTimeout(800);
    await record('export', acc.page, async (page, r) => {
      await r.wait(500);
      await r.tap(page.getByRole('button', { name: '打印 / 导出' }), 'export');
      await r.wait(2600);
    });
    await acc.ctx.close();
  },

  async home() {
    for (const [name, opts] of [['home-phone', phone], ['home-ipad', { w: 1180, h: 820 }], ['home-desktop', { w: 1440, h: 900 }]]) {
      const { ctx, page } = await student(opts);
      await page.goto('/student/me'); await page.waitForLoadState('networkidle');
      await record(name, page, async (page, r) => {
        await r.tap(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '首页' }).first(), 'nav');
        await page.locator('.dc-balance-amount').waitFor();
        r.mark('balance');
        await r.wait(2200);
        if (name === 'home-phone') {
          const y = await page.locator('.dc-txns').evaluate((el) => el.getBoundingClientRect().top + scrollY - 140);
          r.mark('scroll'); await smooth(page, y); await r.wait(2600);
        }
      });
      await ctx.close();
    }
  },
  async ranking() {
    const { ctx, page } = await student();
    await page.goto('/student'); await page.waitForLoadState('networkidle');
    await record('ranking', page, async (page, r) => {
      await r.tap(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '排名' }).first(), 'nav');
      await r.wait(3200);
    });
    await ctx.close();
  },
  async anon() {
    const { ctx, page } = await open({ w: 1440, h: 900 });
    await signIn(page, '工作人员', 'admin');
    await page.goto('/admin/settings'); await page.waitForLoadState('networkidle');
    const sw = page.locator('.dc-switch', { hasText: '排名匿名' });
    await sw.scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollBy(0, 200));
    await record('anon', page, async (page, r) => { await r.wait(600); await r.tap(sw, 'switch'); await r.wait(1600); });
    await ctx.close();
  },
  async book() {
    const { ctx, page } = await open({ w: 1180, h: 820 });
    await page.goto('/book'); await page.waitForLoadState('networkidle');
    await record('book', page, async (page, r) => {
      const cover = page.getByRole('form', { name: '打开存折' });
      await r.wait(400);
      await r.type(cover.getByPlaceholder('学号'), '20260001', 70);
      await r.type(cover.getByPlaceholder('密码'), 'a12345678', 50);
      await r.tap(cover.getByRole('button', { name: '打开存折' }), 'open');
      await page.locator('.dc-book-open').waitFor();
      r.mark('opened');
      await r.wait(2600);
      await r.tap(page.getByRole('navigation', { name: '存折栏目' }).getByRole('link', { name: '明细' }), 'txns');
      await r.wait(2800);
    });
    await ctx.close();
  },
  async credit() {
    const { ctx, page } = await student();
    await page.goto('/student'); await page.waitForLoadState('networkidle');
    await record('credit', page, async (page, r) => {
      await r.tap(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '信用' }).first(), 'nav');
      await r.wait(3500);
    });
    await ctx.close();
  },
  async interest() {
    const { ctx, page } = await student();
    await page.goto('/student'); await page.waitForLoadState('networkidle');
    await record('interest', page, async (page, r) => {
      await r.wait(300);
      await page.evaluate(() => scrollTo(0, 0));
      await r.tap(page.getByRole('link', { name: /攒着的利息/ }), 'open');
      await r.wait(1800);
      const y = await page.locator('.dc-list-head').first().evaluate((el) => el.getBoundingClientRect().top + scrollY - 120);
      r.mark('scroll'); await smooth(page, y); await r.wait(2400);
    });
    await ctx.close();
  },
  async board() {
    const { ctx, page } = await open({ w: 1920, h: 1080, dpr: 2 });
    await page.goto('/board'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
    await record('board', page, async (page, r) => { await r.wait(3500); });
    await page.goto('/clock'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
    await record('clock', page, async (page, r) => { await r.wait(5000); });
    await ctx.close();
  },
  async transfer() {
    const { ctx, page } = await open({ w: 1440, h: 900 });
    await page.goto('/transfer'); await page.waitForLoadState('networkidle');
    let code;
    await record('transfer-send', page, async (page, r) => {
      await r.wait(700);
      await page.locator('input[type="file"]').setInputFiles([
        { name: '海豚银行 11 月报表.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(320_000, 1) },
        { name: '班级活动照片.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(860_000, 2) }]);
      r.mark('added');
      await r.wait(1000);
      await r.tap(page.getByRole('button', { name: /^上传 2 个文件/ }), 'upload');
      await page.locator('.dc-pickup-code').waitFor();
      r.mark('code');
      code = (await page.locator('.dc-pickup-code').textContent()).trim();
      await r.wait(2500);
    });
    const other = await open({ w: 1440, h: 900 });
    await other.page.goto('/transfer'); await other.page.waitForLoadState('networkidle');
    await other.page.getByRole('tab', { name: '接收' }).click(); await other.page.waitForTimeout(800);
    await record('transfer-get', other.page, async (p, r) => {
      await r.wait(500);
      await r.tap(p.getByRole('group', { name: '取件码' }).locator('input').first(), 'box');
      for (const ch of code) { await p.keyboard.type(ch); await r.wait(170); }
      r.mark('typed');
      await r.wait(2600);
    });
    await other.ctx.close(); await ctx.close();
  },

  async counter() {
    const { ctx, page } = await teller();
    const amount = page.getByPlaceholder('请输入金额');
    await record('deposit', page, async (page, r) => {
      await r.wait(500);
      await find(page, r, 'cyn', '陈一诺');
      await r.wait(500);
      for (const f of [10, 10, 10, 5]) { await r.tap(page.getByLabel(`增加一张 ${f} 元`), `face${f}`); await r.wait(220); }
      await r.wait(300);
      await r.tap(page.getByRole('button', { name: '确认存款 35 HTB' }), 'submit');
      await page.locator('.dc-sheet').waitFor();
      await r.wait(800);
      await r.tap(confirm(page, '确认存款'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' });
      r.mark('done');
      await r.wait(1500);
    });
    await record('withdraw', page, async (page, r) => {
      await r.wait(300);
      await r.tap(pick(page, '取款'), 'tab');
      await r.wait(500);
      await r.type(amount, '50', 160);
      r.mark('payout');
      await r.wait(1300);
      await amount.pressSequentially('00', { delay: 160 });
      r.mark('over');
      await r.wait(1300);
      await amount.press('Backspace'); await r.wait(140); await amount.press('Backspace');
      r.mark('back');
      await r.wait(900);
      await r.tap(page.getByRole('button', { name: '确认取款 50 HTB' }), 'submit');
      await page.locator('.dc-sheet').waitFor(); await r.wait(600);
      await r.tap(confirm(page, '确认取款'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' }); r.mark('done');
      await r.wait(1000);
    });
    await record('exchange', page, async (page, r) => {
      await r.wait(300);
      await r.tap(pick(page, '兑换'), 'tab');
      await r.wait(900);
      await r.tap(page.locator('.dc-tile', { hasText: '海豚玩偶' }), 'tile');
      await r.wait(900);
      await r.tap(page.getByRole('button', { name: '确认兑换 30 HTB' }), 'submit');
      await page.locator('.dc-sheet').waitFor(); await r.wait(700);
      await r.tap(confirm(page, '确认兑换'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' }); r.mark('done');
      await r.wait(1600);
    });
    await record('reverse', page, async (page, r) => {
      await r.wait(600);
      await r.tap(receipt(page).getByRole('button', { name: /^冲正兑换 海豚玩偶/ }), 'reverse');
      await page.locator('.dc-sheet').waitFor(); await r.wait(700);
      await r.tap(page.locator('.dc-sheet .dc-check', { hasText: '业务选错' }), 'reason');
      await r.wait(500);
      await r.tap(confirm(page, '确认冲正'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' }); r.mark('done');
      await r.wait(1800);
    });
    await receipt(page).getByRole('button', { name: /^结束办理/ }).click();
    await confirm(page, '结束办理').click();
    await page.waitForTimeout(1500);
    await record('offline', page, async (page, r) => {
      await r.wait(600);
      await ctx.setOffline(true); r.mark('offline');
      await page.locator('.dc-notice', { hasText: '离线登记' }).waitFor(); r.mark('notice');
      await r.wait(1200);
      await find(page, r, 'lsy', '李思远');
      await r.tap(page.getByLabel('增加一张 5 元'), 'face');
      await r.wait(300);
      await r.tap(page.getByRole('button', { name: '确认存款 5 HTB' }), 'submit');
      await page.locator('.dc-sheet').waitFor(); await r.wait(500);
      await r.tap(confirm(page, '登记存款'), 'confirm');
      await r.wait(900);
      await ctx.setOffline(false); r.mark('online');
      await r.tap(receipt(page).getByRole('button', { name: /^结束办理/ }), 'end');
      await page.locator('.dc-sheet').waitFor(); await r.wait(400);
      await r.tap(confirm(page, '结束办理'), 'end2');
      await page.locator('.dc-notice', { hasText: '待上传' }).waitFor(); r.mark('pending');
      await r.wait(900);
      await r.tap(page.getByRole('button', { name: '上传' }), 'upload');
      await page.locator('.dc-notice', { hasText: '待上传' }).waitFor({ state: 'detached' }); r.mark('done');
      await r.wait(1500);
    });
    await record('term', page, async (page, r) => {
      await r.wait(400);
      await find(page, r, 'cyn', '陈一诺');
      await r.tap(pick(page, '定期'), 'tab');
      await r.wait(700);
      await r.type(amount, '200', 150);
      await r.wait(300);
      for (const w of [2, 4, 12, 24, 48]) {
        await r.tap(page.getByRole('radiogroup', { name: '存期' }).locator('.dc-choice').filter({ hasText: new RegExp(`^${w} 周`) }).first(), `w${w}`);
        await r.wait(w === 48 ? 1500 : 240);
      }
      await r.tap(page.getByRole('button', { name: '开定期', exact: true }), 'submit');
      await page.locator('.dc-sheet').waitFor(); await r.wait(700);
      await r.tap(confirm(page, '确认开定期'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' }); r.mark('done');
      await r.wait(1600);
    });
    await receipt(page).getByRole('button', { name: /^结束办理/ }).click();
    await confirm(page, '结束办理').click();
    await page.waitForTimeout(1200);
    await record('loan', page, async (page, r) => {
      await r.wait(400);
      await find(page, r, 'zxm', '张小明');
      await r.tap(pick(page, '贷款'), 'tab');
      await r.wait(700);
      await r.type(amount, '200', 150);
      await r.type(page.getByPlaceholder('例如：买文具'), '买画具', 120);
      await r.tap(page.getByRole('group', { name: '期数' }).locator('label', { hasText: /^12 期$/ }), 'periods');
      await r.wait(1400);
      await r.tap(page.locator('.dc-actions').getByRole('button', { name: '放款', exact: true }), 'submit');
      await page.locator('.dc-sheet').waitFor(); await r.wait(1000);
      await r.tap(confirm(page, '确认放款'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' }); r.mark('done');
      await r.wait(1200);
      const y = await page.getByRole('list', { name: '还款计划' }).evaluate((el) => el.getBoundingClientRect().top + scrollY - 200).catch(() => 400);
      r.mark('scroll'); await smooth(page, y); await r.wait(2200);
    });
    await receipt(page).getByRole('button', { name: /^结束办理/ }).click();
    await confirm(page, '结束办理').click();
    await page.waitForTimeout(1200);
    await page.locator('.dc-nav-item', { hasText: '考勤' }).click();
    await page.waitForTimeout(1500);
    await record('settle', page, async (page, r) => {
      await r.wait(400);
      await r.tap(page.getByRole('button', { name: '下班', exact: true }), 'start');
      const card = page.locator('section[aria-label="点储蓄盒"]');
      await card.locator('.dc-qty').first().waitFor();
      await r.wait(700);
      for (const qty of await card.locator('.dc-qty').all()) {
        const expected = (await qty.locator('.dc-qty-sum b').textContent()).trim();
        await r.type(qty.locator('.dc-qty-input'), /^\d+$/.test(expected) ? expected : '0', 120);
        r.mark('row'); await r.wait(300);
      }
      await r.tap(page.locator('.dc-actions').getByRole('button', { name: '核对' }), 'check');
      await card.locator('.dc-notice-success, .dc-notice-danger').waitFor(); r.mark('done');
      await r.wait(2200);
    });
    await ctx.close();
  },
  async home() {
    for (const [name, opts] of [['home-phone', phone], ['home-ipad', { w: 1180, h: 820 }], ['home-desktop', { w: 1440, h: 900 }]]) {
      const { ctx, page } = await student(opts);
      await page.goto('/student/me'); await page.waitForLoadState('networkidle');
      await record(name, page, async (page, r) => {
        await r.tap(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '首页' }).first(), 'nav');
        await page.locator('.dc-balance-amount').waitFor();
        r.mark('balance');
        await r.wait(2200);
        if (name === 'home-phone') {
          const y = await page.locator('.dc-txns').evaluate((el) => el.getBoundingClientRect().top + scrollY - 140);
          r.mark('scroll'); await smooth(page, y); await r.wait(2600);
        }
      });
      await ctx.close();
    }
  },
  async ranking() {
    const { ctx, page } = await student();
    await page.goto('/student'); await page.waitForLoadState('networkidle');
    await record('ranking', page, async (page, r) => {
      await r.tap(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '排名' }).first(), 'nav');
      await r.wait(3200);
    });
    await ctx.close();
  },
  async anon() {
    const { ctx, page } = await open({ w: 1440, h: 900 });
    await signIn(page, '工作人员', 'admin');
    await page.goto('/admin/settings'); await page.waitForLoadState('networkidle');
    const sw = page.locator('.dc-switch', { hasText: '排名匿名' });
    await sw.scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollBy(0, 200));
    await record('anon', page, async (page, r) => { await r.wait(600); await r.tap(sw, 'switch'); await r.wait(1600); });
    await ctx.close();
  },
  async book() {
    const { ctx, page } = await open({ w: 1180, h: 820 });
    await page.goto('/book'); await page.waitForLoadState('networkidle');
    await record('book', page, async (page, r) => {
      const cover = page.getByRole('form', { name: '打开存折' });
      await r.wait(400);
      await r.type(cover.getByPlaceholder('学号'), '20260001', 70);
      await r.type(cover.getByPlaceholder('密码'), 'a12345678', 50);
      await r.tap(cover.getByRole('button', { name: '打开存折' }), 'open');
      await page.locator('.dc-book-open').waitFor();
      r.mark('opened');
      await r.wait(2600);
      await r.tap(page.getByRole('navigation', { name: '存折栏目' }).getByRole('link', { name: '明细' }), 'txns');
      await r.wait(2800);
    });
    await ctx.close();
  },
  async credit() {
    const { ctx, page } = await student();
    await page.goto('/student'); await page.waitForLoadState('networkidle');
    await record('credit', page, async (page, r) => {
      await r.tap(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '信用' }).first(), 'nav');
      await r.wait(3500);
    });
    await ctx.close();
  },
  async interest() {
    const { ctx, page } = await student();
    await page.goto('/student'); await page.waitForLoadState('networkidle');
    await record('interest', page, async (page, r) => {
      await r.wait(300);
      await page.evaluate(() => scrollTo(0, 0));
      await r.tap(page.getByRole('link', { name: /攒着的利息/ }), 'open');
      await r.wait(1800);
      const y = await page.locator('.dc-list-head').first().evaluate((el) => el.getBoundingClientRect().top + scrollY - 120);
      r.mark('scroll'); await smooth(page, y); await r.wait(2400);
    });
    await ctx.close();
  },
  async board() {
    const { ctx, page } = await open({ w: 1920, h: 1080, dpr: 2 });
    await page.goto('/board'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
    await record('board', page, async (page, r) => { await r.wait(3500); });
    await page.goto('/clock'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
    await record('clock', page, async (page, r) => { await r.wait(5000); });
    await ctx.close();
  },
  async transfer() {
    const { ctx, page } = await open({ w: 1440, h: 900 });
    await page.goto('/transfer'); await page.waitForLoadState('networkidle');
    let code;
    await record('transfer-send', page, async (page, r) => {
      await r.wait(700);
      await page.locator('input[type="file"]').setInputFiles([
        { name: '海豚银行 11 月报表.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(320_000, 1) },
        { name: '班级活动照片.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(860_000, 2) }]);
      r.mark('added');
      await r.wait(1000);
      await r.tap(page.getByRole('button', { name: /^上传 2 个文件/ }), 'upload');
      await page.locator('.dc-pickup-code').waitFor();
      r.mark('code');
      code = (await page.locator('.dc-pickup-code').textContent()).trim();
      await r.wait(2500);
    });
    const other = await open({ w: 1440, h: 900 });
    await other.page.goto('/transfer'); await other.page.waitForLoadState('networkidle');
    await other.page.getByRole('tab', { name: '接收' }).click(); await other.page.waitForTimeout(800);
    await record('transfer-get', other.page, async (p, r) => {
      await r.wait(500);
      await r.tap(p.getByRole('group', { name: '取件码' }).locator('input').first(), 'box');
      for (const ch of code) { await p.keyboard.type(ch); await r.wait(170); }
      r.mark('typed');
      await r.wait(2600);
    });
    await other.ctx.close(); await ctx.close();
  },

  async deposit() {
    const { ctx, page } = await teller();
    await record('deposit', page, async (page, r) => {
      await r.wait(500);
      await find(page, r, 'cyn', '陈一诺');
      await r.wait(700);
      for (const f of [10, 10, 10, 5]) { await r.tap(page.getByLabel(`增加一张 ${f} 元`), `face${f}`); await r.wait(260); }
      await r.wait(400);
      await r.tap(page.getByRole('button', { name: '确认存款 35 HTB' }), 'submit');
      await page.locator('.dc-sheet').waitFor();
      await r.wait(900);
      await r.tap(confirm(page, '确认存款'), 'confirm');
      await page.locator('.dc-sheet').waitFor({ state: 'detached' });
      r.mark('done');
      await r.wait(1500);
    });
    await ctx.close();
  },
};

for (const name of process.argv.slice(2)) await scenes[name]();
await close();
