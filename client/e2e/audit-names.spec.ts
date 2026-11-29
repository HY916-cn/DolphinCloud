import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { actionName, fieldsOf, groupOf, knownColumn, SETTINGS, TABLES } from '../src/lib/audit';
import { resetData, signIn, sql } from './helpers';

// 日志 reads in Chinese (design system data.md 日志（后台）): every action the database can log and every column of
// every audited table has a name in lib/audit.ts or is listed as never shown, and an entry shows no code or uuid.
test.describe.configure({ mode: 'serial' });
test.beforeAll(resetData);

const rows = (statement: string) => sql(statement).split('\n').filter(Boolean);

test('every action, audited table, column and parameter has a name or is listed as hidden', () => {
  // Function logs: app_private.log('…') and log_system('…'), and the sign-in hook's own inserts into audit_log.
  const logged = rows(String.raw`
    select distinct m[1] from pg_proc p, regexp_matches(p.prosrc, 'app_private\.log(?:_system)?\(\s*''([a-z_]+\.[a-z_]+)''', 'g') m
    union select distinct m[1] from pg_proc p,
      regexp_matches(p.prosrc, 'insert into public\.audit_log[^;]*?values\s*\([^,]*,\s*''([a-z_]+\.[a-z_]+)''', 'g') m`);
  // And those the dolphin command writes from the container (backups, 理财取数).
  const command = readFileSync(resolve('..', 'docker/bin/dolphin'), 'utf8');
  const fromCommand = [...command.matchAll(/^\s*audit ([a-z_]+\.[a-z_]+)|log_system\('([a-z_]+\.[a-z_]+)'/gm)].map((m) => m[1] ?? m[2]);
  expect(logged.length).toBeGreaterThan(20);
  expect(fromCommand).toEqual(expect.arrayContaining(['backup.create', 'backup.restore', 'wealth.fetch_failed']));
  for (const action of [...logged, ...fromCommand]) {
    expect(actionName(action), action).not.toBe('其他操作');
    expect(fieldsOf(action), action).toBeDefined();
    expect(groupOf(action), action).not.toBeNull();
  }

  // Trigger rows: the tables with app_private.audit_row, and every column of each.
  const columns = rows(`
    select c.relname || '.' || col.column_name from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_proc f on f.oid = t.tgfoid
    join information_schema.columns col on col.table_schema = 'public' and col.table_name = c.relname
    where f.proname = 'audit_row' and not t.tgisinternal`);
  const tables = [...new Set(columns.map((c) => c.split('.')[0]))];
  expect(tables.length).toBeGreaterThan(15);
  for (const table of tables) {
    expect(TABLES[table], table).toBeDefined();
    for (const op of ['insert', 'update', 'delete']) expect(groupOf(`${table}.${op}`), `${table}.${op}`).not.toBeNull();
  }
  for (const column of columns) expect(knownColumn(column.split('.')[0], column.split('.')[1]), column).toBe(true);

  // 参数 entries are titled by the parameter's name.
  for (const key of rows('select key from public.settings')) expect(SETTINGS[key], key).toBeDefined();
});

test('a 信用分 pause and its 风险提醒 read in Chinese, with no code or uuid', async ({ page }) => {
  // As set_credit_enabled logs it; the trigger on audit_log raises the 信用分开关 alert, whose row is logged in turn.
  sql(`insert into public.audit_log (actor_id, action, target, before, after)
    select id, 'credit.switch', 'settings:credit_enabled', '{"enabled": true}', '{"enabled": false, "reason": null, "students": 3}'
    from public.profiles where login_id = 'admin'`);
  await signIn(page, '工作人员', 'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/audit');
  const code = /[a-z]+[._:][a-z_]+|[0-9a-f]{8}-[0-9a-f]{4}-/;

  const alert = page.locator('details', { has: page.locator('.dc-txn-title', { hasText: '新增风险提醒 · 信用分开关' }) }).first();
  await alert.locator('summary').click();
  const kv = alert.locator('.dc-kv');
  await expect(kv).toContainText('种类信用分开关');
  await expect(kv).toContainText('状态未处理');
  await expect(kv).toContainText('经办人银行管理员');
  await expect(kv).toContainText('详情 · 涉及学生3 位');
  await expect(kv).toContainText('详情 · 开启否');
  await expect(kv).toContainText('详情 · 原因—');
  // The title and the fields; the device line under the time is the device's own id.
  const read = async (d: typeof alert) => `${await d.locator('.dc-txn-title').innerText()} ${await d.locator('.dc-kv').innerText()}`;
  expect(await read(alert)).not.toMatch(code);
  expect(await read(alert)).not.toMatch(/[A-Za-z]{3,}/);

  const pause = page.locator('details', { has: page.locator('.dc-txn-title', { hasText: '信用分开关 · 暂停' }) }).first();
  await pause.locator('summary').click();
  await expect(pause.locator('.dc-kv')).toContainText('开启是 → 否');
  await expect(pause.locator('.dc-kv')).toContainText('涉及学生3 位');
  await expect(pause.locator('.dc-kv')).toContainText('原因—');
  expect(await read(pause)).not.toMatch(/[A-Za-z]{3,}/);

  // No entry on the page shows a code or a uuid, opened or not.
  const entries = page.locator('section[aria-label="操作日志"] details');
  for (let i = 0; i < await entries.count(); i++) await entries.nth(i).evaluate((d) => { (d as HTMLDetailsElement).open = true; });
  expect(await page.locator('section[aria-label="操作日志"]').innerText()).not.toMatch(code);
  await expect(page.locator('section[aria-label="操作日志"] .dc-txn-title', { hasText: '其他操作' })).toHaveCount(0);
});
