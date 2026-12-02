# 海豚云 2026-12-01 审查修复计划 / DolphinCloud Fix Plan for the 2026-12-01 Audit

| 项目 / Item | 内容 / Detail |
| --- | --- |
| 依据 / Source | [audit-2026-12-01.md](audit-2026-12-01.md)，审查基线 `81997a4` |
| 复验 / Verification | [audit-2026-12-01-verification.md](audit-2026-12-01-verification.md)，复验基线 `5035353` |
| 编制 / Prepared | 2026-12-02 |
| 范围 / Scope | 23 条：Must 2、Should 19、Nice 2 / 23 findings: 2 Must, 19 Should, 2 Nice |
| 状态 / Status | 23 条全部修复、验证并上线（`89e0ab1`）/ All 23 fixed, verified and released (`89e0ab1`) |

> 编制说明：本计划按审查报告的 23 条编排范围、顺序、修法与验收。截至编制时，全部条目已修复并验证，因此每项标出提交与证据；计划本身仍作为上线前的复核清单使用。
>
> Note: This plan derives its scope, order, fixes and acceptance from the audit's 23 findings. As of this writing every item is fixed and verified, so each entry records its commit and evidence; the plan remains useful as a pre-launch checklist.

## 1. 结论与原则 / Summary and Principles

- 审查共 23 条：2 条 Must 是静默的金融正确性错误和柜员可触发的资源耗尽，必须当次修复；19 条 Should 决定故障时能否恢复、净值能否持续更新，以及前端在弱网和异常数据下是否可操作；2 条 Nice 是低危信息暴露和文档缺口。
  - The audit has 23 findings: the 2 Must items are a silent financial-correctness bug and a teller-triggerable resource exhaustion, and must ship in the same release; the 19 Should items decide whether the site recovers from failure, whether net values keep updating, and whether the client stays usable on weak networks and unexpected data; the 2 Nice items are low-risk information exposure and a documentation gap.

- 修复按风险分 6 批：账务正确性 → 净值与定时任务 → 备份、恢复与发布 → 对外暴露面 → 前端可用性 → 总验收。测试补齐（#19）不单独放在最后，而是随各批落地；最后一批只做全量回归和上线。
  - The work is ordered in six waves by risk: ledger correctness → net values and jobs → backup, restore and publishing → external exposure → client usability → final acceptance. Test coverage (#19) is not deferred to the end but lands with each wave; the last wave is only full regression and release.

- 不是能上线就停：每项必须在旧代码上能复现、在新代码上通过，并经过与改动风险相称的验证（pgTAP / 冒烟 / e2e / 恢复测试 / 升级与回滚）。
  - "It compiles" is not done: each fix must fail on the old code and pass on the new one, and is verified in proportion to its risk (pgTAP, smoke, e2e, restore test, upgrade and rollback).

- 只做审查要求的最小改动，优先复用现有函数、脚本和约束，不引入新依赖；迁移只增不改，已执行的迁移保持原样。
  - Make the smallest change that closes the finding, reuse existing functions, scripts and constraints, and add no dependencies; migrations are append-only and applied migrations are never edited.

- 已确认的取舍不重开；要改产品规则（例如杠杆价差、4 位取件码）时另立条目，由产品方决定。
  - Reopen no accepted trade-off; changing a product rule (the leverage price window, the 4-digit pickup code) is a separate decision for the product owner.

- 前后端、文档同批对齐：新增错误码、金额上限、界面文案尽量落在同一次发布里，旧客户端至少能按通用错误继续办理。
  - Client, server and docs agree as far as possible within one release: new error codes, amount caps and wording ship together, and an older client can at least continue through a generic error.

## 2. 批次与顺序 / Waves and Order

| 批次 Wave | 条目 Items | 目标 Goal | 退出条件 Exit criteria |
| --- | --- | --- | --- |
| W0 账务正确性 / Ledger correctness | #1 #2 | 止住净值永久错位与找零资源耗尽 / stop permanent NAV drift and change-making exhaustion | pgTAP 63；62、07、28 回归通过 / pgTAP 63; 62, 07, 28 regress clean |
| W1 净值与定时任务 / Net values and jobs | #8 #11 #12 #13 #22，以及 #19 中对应用例 / #8 #11 #12 #13 #22 plus their tests in #19 | 补跑等于按时运行；大额持仓不再卡死任务；锁序一致 / catch-up equals on-time; large holdings no longer stall jobs; one lock order | pgTAP 63、64；`run_daily` 全量通过 / pgTAP 63, 64; full `run_daily` |
| W2 备份、恢复与发布 / Backup, restore and publishing | #3 #4 #5 #6 #7 #9 #10 #23 | 中断可恢复、备份可信、发布的就是测过的镜像 / interrupted restores recover; backups are trustworthy; the published image is the tested one | `restore-test.sh` 13 项；upgrade/rollback；CI digest 一致 / all 13 restore-test steps; upgrade/rollback; digest match |
| W3 对外暴露面 / External exposure | #20 #21 | 匿名发送不能占满配额；知道登录名不能锁死本人 / anonymous sends cannot fill the quota; a known login cannot lock its owner out | pgTAP 65；冒烟经 HTTPS 验证 / pgTAP 65; smoke over HTTPS |
| W4 前端可用性 / Client usability | #14 #15 #16 #17 #18 | 断网、异常数据、多标签页下都有出口和回执 / an exit and a receipt under stalls, bad data and multiple tabs | `audit-1201.spec.ts`；typecheck、lint、单测 / `audit-1201.spec.ts`; typecheck, lint, unit tests |
| W5 总验收与上线 / Final acceptance | #19 全量 / all of #19 | 在正式镜像、正式服务器上闭环 / close the loop on the release image and production | CI 全绿；正式服务器升级与演练 / CI green; production upgrade and drill |

依赖与顺序说明 / Dependencies and order:

- #3 的恢复标记与工作目录清理是 #4、#5、#7、#10 的基础，先合入同一批脚本改动；#9 依赖这些镜像和脚本定稿后再改 CI 发布链路。
  - The restore marker and work-directory cleanup in #3 underpin #4, #5, #7 and #10; land them in one script change first. #9 changes the CI release path only after those image and script changes are final.
- #20 新增的 `finish_transfer` 检查让客户端可能在“文件已传完”后收到 `STORAGE_FULL`，因此 #14 的文案与状态处理必须与 #20 同一次发布上线（开发上分别落在 W3、W4）。
  - #20 makes `finish_transfer` able to return `STORAGE_FULL` after the bytes are already uploaded, so #14's wording and state handling must ship in the same release as #20 (developed in W3 and W4 respectively).
- #19 的每条用例随对应修复进入同一个提交；旧镜像上失败、新镜像上通过，才算这条修复完成。
  - Each #19 case enters the same commit as its fix; a fix is done only when its case fails on the old image and passes on the new one.
- 文档 #23 与 #10 的行为同批更新，避免文档描述与恢复脚本不一致。
  - The documentation in #23 changes with the behavior in #10, so the restore steps never describe something the script does not do.

## 3. 修复项明细 / Fix Items

### 3.1 Must

#### Must #1 · 更正按休市计入的行情后，次日涨跌被重复计入 / A corrected closed day counts the next day's move twice

- **位置 Where**：`supabase/migrations/20261227000000_wealth_correct.sql:140-143`、`:147-150`、`:161-165`；`supabase/tests/62_wealth_correct.sql:136-147`
- **问题 Problem**
  - 按休市计入的 inferred 工作日没有 `close` 和 `prev_close`。只补涨跌时，`close` 由空的 `prev_close` 推出，仍为 NULL；`:161` 的次日更新条件 `v_old.close is not null` 不成立，次日 `prev_close`/`change` 不会重算。次日的原涨跌以更早的收盘价为基准，已经包含这一天的涨跌，于是从次日起重复计入一次，所有持有中理财的现值、卖出、注销和平仓兑付都按错误净值结算；`check_balances` 只核对本金，发现不了。
  - An inferred weekday (no `wealth_days` row, counted as a 0% move) has NULL `close` and `prev_close`. Correcting it by change only computes `close` from a NULL `prev_close`, so it stays NULL, and the condition at `:161` (`v_old.close is not null`) never recalculates the next day's `prev_close`/`change`. That day's original change was based on an earlier close and already includes this day's move, so the move is counted a second time from then on. Every open holding's value and every sale, closure and liquidation payout settles at a wrong NAV, and `check_balances` only checks principal.
- **修法 Fix**
  - `correct_wealth_day` 在前一收盘价为空时，取这一天之前最近的 `close` 作基准，并写入这一天的 `close`；这一天有收盘价时，下一个有记录的交易日的涨跌按它重算。这类日子也可以直接补收盘价，不再只能补涨跌。估值前按学号锁账户（见 #13）。
  - When `prev_close` is NULL, `correct_wealth_day` takes the latest `close` before the day as the base and writes the day's `close`; when the day has a close, the next recorded day's change is recalculated from it. Such a day can now be corrected by close as well as by change. Accounts are locked in `student_no` order before valuation (see #13).
- **验收 Acceptance**
  - pgTAP 63：恒生指数漏了 3 月 4 日（按休市计入），补涨跌或补收盘价后，净值与一开始就取到正确行情完全一致；次日涨跌只计一次。
  - pgTAP 63: Hang Seng is missing 4 March (treated as closed); correcting it by change or by close yields exactly the NAVs of having had the right market data from the start, and the next day's move is counted once.
- **状态 Status**：已修复 / Fixed — `c0ed82c`，迁移 `20261228000100_wealth_correct_closed_day.sql`，pgTAP 63。

#### Must #2 · 现金付出与找零金额没有上限 / Cash payouts and change have no amount cap

- **位置 Where**：`supabase/migrations/20261225000000_cash_box_change.sql:58`、`:118-133`、`:276`；`supabase/migrations/20261102000400_rpc_fixes.sql:18-28`
- **问题 Problem**
  - `box_change` 按 `(金额 + 1) × 面额数` 建 DP 表，`pay_out` 对金额没有上限（只有 `cash_plan` 限 100,000），而收银允许单个面额 100,000 张、合计 10,000,000 HTB。默认面额 `[1,2,5,10]` 时找零可达约 1,799,999，DP 表约 900 万个 integer（约 34 MB）、约 700 万次循环；面额配置到含 100 时找零可达约 9,999,999，表约 8,000 万个 integer（约 300 MB）。柜员用大额现金买 1 HTB 商品即可触发，持锁期间该账户收银与存取款被阻塞；反复或并发触发可把小型部署撑到 OOM。
  - `box_change` builds a DP table of `(amount + 1) × denominations` entries, and `pay_out` has no cap (only `cash_plan` caps at 100,000), while cash received allows 100,000 notes per denomination up to 10,000,000 HTB. With the default `[1,2,5,10]` the change can reach about 1,799,999 — roughly 9 million integers (~34 MB) and ~7 million loops; with denominations configured up to 100 it can reach about 9,999,999 — roughly 80 million integers (~300 MB). A teller buying a 1 HTB item with a huge note triggers it; the account's cashier and deposit/withdraw paths block for the duration, and repeated or concurrent calls can drive a small deployment to OOM.
- **修法 Fix**
  - 一笔现金付出最多 100,000 HTB，在配钞之前拒绝：`INVALID_AMOUNT`（`{"amount","max":100000}`）。取款、兑换找零、现金放款都经过 `pay_out`；超过上限不拆成多笔，由柜员分笔办理，客户端写明上限。
  - A single cash payout is at most 100,000 HTB, refused before any notes are worked out: `INVALID_AMOUNT` with `{"amount","max":100000}`. Withdrawals, exchange change and cash loans all pass through `pay_out`; amounts above the cap are not split automatically but handled in separate operations, and the client states the limit.
- **验收 Acceptance**
  - pgTAP 63：找零 999,999 HTB、直接付出 1,000,000 HTB 都在 1 秒内被拒；100,000 HTB 照常办理。前端文案 `6274de5`、`490680f`。
  - pgTAP 63: change of 999,999 HTB and a direct payout of 1,000,000 HTB are both refused within one second; 100,000 HTB still works. Client wording in `6274de5` and `490680f`.
- **状态 Status**：已修复 / Fixed — `c0ed82c`，迁移 `20261228000200_cash_payout_limit.sql`，pgTAP 63；前端 `6274de5`、`490680f`。

### 3.2 Should：净值、定时任务与测试 / Should: net values, jobs and tests

#### Should #3 · 恢复在换 Storage 与换数据库之间被停 / A restore stopped between the Storage swap and the database swap

- **位置 Where**：`docker/bin/dolphin:56`、`:73`、`:80-82`、`:84-94`、`:100-149`；`docker/bin/dolphin-entrypoint:68`
- **问题 Problem**
  - restore 先写 `phase in` 并把当前 `/data/storage` 移入工作目录，再 rename 数据库。kill -9 落在两步之间时，数据库仍是旧的、`/data/storage` 已是备份里的文件，当前文件留在 `.restore.*` 工作目录。`restore_leftovers` 只在下次 `dolphin restore` 开始时运行，入口脚本启动前不检查 `.restore.*`，直接 exec supervisord，站点带着“旧库 + 备份文件”运行，直到有人再跑一次 restore。
  - Restore writes `phase in`, moves the current `/data/storage` into its work directory, then renames the database. A kill -9 between the two leaves the old database with the backup's files, while the current files stay in `.restore.*`. `restore_leftovers` runs only at the start of the next `dolphin restore`, and the entrypoint does not check `.restore.*` before exec'ing supervisord, so the site runs with the old database and the backup's files until someone runs restore again.
- **修法 Fix**
  - 换 Storage 之前写 `phase` 标记；入口脚本发现 `/data/storage/.restore.*` 时先只启动 Postgres，执行 `dolphin recover`：库尚未替换就把 Storage 的文件放回原处，并删除 `dolphin_restore`、`dolphin_old`，然后照常启动。`dolphin restore` 遇到上次留下的工作目录时，先停掉所有服务再收尾。
  - A `phase` marker is written before the Storage swap. When the entrypoint finds `/data/storage/.restore.*`, it starts Postgres alone and runs `dolphin recover`: if the database was not replaced it puts Storage's files back and drops `dolphin_restore` and `dolphin_old`, then starts normally. `dolphin restore` stops storage and dolphin-jobs before cleaning up leftovers.
- **验收 Acceptance**
  - `restore-test.sh` 第 5、6 步。12 月 2 日正式服务器演练：`dolphin_restore` 出现后 `docker kill`，重启日志出现 `a restore was stopped midway; putting Storage's files right`，各项计数与演练前相同，所有服务 healthy。
  - `restore-test.sh` steps 5 and 6. Production drill on 2 December: `docker kill` after `dolphin_restore` appeared; the restart logged `a restore was stopped midway; putting Storage's files right`, all counts matched the pre-drill values, and every service was healthy.
- **状态 Status**：已修复 / Fixed — `0710618`；`restore-test.sh` 第 5、6 步；正式服务器演练（ACCEPTANCE.md 2026-12-02）。

#### Should #4 · 备份失败留下临时目录与 `.part`，`status` 误报最新备份 / A failed backup leaves debris and `status` reports it as the latest

- **位置 Where**：`docker/bin/dolphin:20-40`、`:37`、`:311`
- **问题 Problem**
  - backup 用 `mktemp -d`，`pg_dump`、tar 或 age 失败时提前退出，`rm -rf $tmp` 不执行，tar/age 写出的 `*.part` 也不清理；retention 又明确排除 `*.part`，失败产物会一直留着。`status` 的 `ls -1t | head -1` 不看后缀，会把 `.part` 当成最新备份。若 `pg_dump` 成功而加密或打包失败，`.part` 每天接近一个完整备份，最终占满 `/data`，Postgres 写 WAL 失败而停库。
  - `backup` uses `mktemp -d` and exits early when `pg_dump`, tar or age fails, so `rm -rf $tmp` never runs and the `*.part` that tar/age wrote is not cleaned. Retention explicitly excludes `*.part`, so debris stays. `status` takes `ls -1t | head -1` regardless of suffix and reports a `.part` as the latest backup. If `pg_dump` succeeds but encryption or packing fails, a near-full-size `.part` appears every day until `/data` fills and Postgres stops on WAL.
- **修法 Fix**
  - backup 加 `trap`，退出时清理本次的临时目录和 `.part`；开始前清理之前被杀的备份留下的 `.part`；空归档算失败。同一秒里已有同名备份时等到下一秒再取名，不覆盖。`status` 与 retention 只认完整、非空的归档；没有时写 `none`。
  - A trap removes this run's temp directory and `.part` on exit; the run starts by removing `.part` files left by a killed backup; an empty archive counts as failure. A same-second name collision waits for the next second instead of overwriting. `status` and retention count only whole, non-empty archives, and `status` writes `none` when there is none.
- **验收 Acceptance**
  - `restore-test.sh` 第 1b 步：替身 `age` 写出一半后失败，不留 `.part` 和临时目录，`status` 仍是上一个备份。同一秒两次备份不覆盖由 `39928b2` 修复并有回归用例（`dc8b893`）。
  - `restore-test.sh` step 1b: a stand-in `age` fails halfway; no `.part` and no temp directory remain, and `status` still names the previous backup. Same-second overwrites are fixed in `39928b2` with a regression case (`dc8b893`).
- **状态 Status**：已修复 / Fixed — `0710618`、`39928b2`、`dc8b893`；`restore-test.sh` 第 1b 步。

#### Should #5 · 备份与恢复之间没有互斥锁 / Backup and restore are not mutually exclusive

- **位置 Where**：`docker/bin/dolphin` 的 backup/restore；对照 `docker/bin/dolphin-migrate:6-7` 的 `flock /data/run/migrate.lock`
- **问题 Problem**
  - backup 和 restore 都不取锁。两个 restore 会各自 `drop database ... (force)` 并交错替换 `/data/storage`；restore 与 02:00 的 backup 并发时，备份可能读到旧库、却打包新文件，产出一个互相不一致的归档。
  - Neither backup nor restore takes a lock. Two restores each run `drop database ... (force)` and swap `/data/storage` interleaved; a restore concurrent with the 02:00 backup can read the old database while packing the new files, producing an inconsistent archive.
- **修法 Fix**
  - `restore` 取 `/data/run/restore.lock`（第二个恢复直接拒绝）和 `/data/run/data.lock`（等正在进行的备份最多 10 分钟）；`backup` 取 `data.lock`，最多等 1 小时。恢复自己的安全备份在锁内进行。
  - `restore` takes `/data/run/restore.lock` (a second restore is refused) and `/data/run/data.lock` (waits up to 10 minutes for a running backup); `backup` takes `data.lock` and waits up to 1 hour. The restore's own safety backup happens inside the lock.
- **验收 Acceptance**
  - `restore-test.sh` 第 4 步：恢复停在 `pg_restore` 时，第二个恢复被拒绝，备份一直等待且不写任何文件。
  - `restore-test.sh` step 4: with a restore paused in `pg_restore`, a second restore is refused and the backup waits without writing any file.
- **状态 Status**：已修复 / Fixed — `0710618`；`restore-test.sh` 第 4 步。

#### Should #6 · 首次启动写秘密文件不是原子操作 / The secrets file is not written atomically on first start

- **位置 Where**：`docker/bin/dolphin-entrypoint:42-53`、`:54`、`:58-60`
- **问题 Problem**
  - 首次启动用 heredoc 直接覆盖 `/data/secrets/env`。写一半被 kill/OOM 时文件已存在但缺键，下次启动 `[ ! -f ... ]` 为假，跳过生成；`set -a; . /data/secrets/env` 后 `$ANON_KEY` 为空，`set -u` 下 `config.js` 写入或 supervisord 的 `%(ENV_JWT_SECRET)s` 插值失败，容器进入重启循环。
  - The first start overwrites `/data/secrets/env` in place with a heredoc. A kill or OOM mid-write leaves an existing file missing keys; the next start's `[ ! -f ... ]` is false, generation is skipped, `$ANON_KEY` is empty after `set -a; . /data/secrets/env`, and under `set -u` writing `config.js` or interpolating `%(ENV_JWT_SECRET)s` in supervisord fails, putting the container in a restart loop.
- **修法 Fix**
  - 先算出四个键，在 `umask 077` 下写 `env.tmp`，再 `mv` 原子替换。每次启动都检查四个键都非空，缺哪个报哪个并退出。
  - The four keys are computed first, written to `env.tmp` under `umask 077`, and renamed into place. Every start checks that all four are non-empty and stops, naming the missing one.
- **验收 Acceptance**
  - `restore-test.sh` 第 0 步：只有 `POSTGRES_PASSWORD` 的 `env` 让容器报 `has no JWT_SECRET` 并退出；正常启动后 `env` 为 600，不留 `env.tmp`。
  - `restore-test.sh` step 0: an `env` with only `POSTGRES_PASSWORD` makes the container exit with `has no JWT_SECRET`; a normal start leaves `env` mode 600 and no `env.tmp`.
- **状态 Status**：已修复 / Fixed — `0710618`；`restore-test.sh` 第 0 步。

#### Should #7 · 停机跨过备份时间后不补做 / No catch-up backup after downtime

- **位置 Where**：`docker/bin/dolphin-backup-schedule:4-11`
- **问题 Problem**
  - 调度器只计算“今天/明天的 02:00”然后 sleep，没有启动时补做。容器 02:01 恢复运行时，当天不会再有备份，要等到次日 02:00，停机维护日的 RPO 可能超过 24 小时。
  - The scheduler only computes today's or tomorrow's 02:00 and sleeps; it has no catch-up at start. A container back at 02:01 has no backup that day and waits until the next 02:00, so RPO can exceed 24 hours on a maintenance day.
- **修法 Fix**
  - 调度器启动后等迁移完成（`dolphin ready`）；最新完整备份超过 24 小时就立即备份一次。
  - On start the scheduler waits for migrations (`dolphin ready`); if the latest complete backup is more than a day old, it runs a backup immediately.
- **验收 Acceptance**
  - `restore-test.sh`：新卷启动即有一个备份；把备份改成两天前再重启调度，补做一个；一天内有备份时不补做。
  - `restore-test.sh`: a new volume starts with a backup; aging the backup to two days and restarting the scheduler triggers one catch-up; a backup within a day is not repeated.
- **状态 Status**：已修复 / Fixed — `0710618`；`restore-test.sh` 启动补做备份一步。

#### Should #8 · `jobs fetch` 用进程替换，`psql` 失败被静默当成成功 / `jobs fetch` hides a failed `psql` as success

- **位置 Where**：`docker/bin/dolphin:270-282`；`docker/bin/dolphin-jobs:20`
- **问题 Problem**
  - `done < <(psql_ ...)` 的退出码不会传给循环，`failed` 只在循环体里置 1，`dolphin-jobs` 又对整个 fetch 加 `|| true`。psql 连接失败、`wealth_params` 为空或返回零行时，函数仍以成功结束，不写 `wealth.fetch_failed`，净值停更无人发现。
  - The exit status of `done < <(psql_ ...)` does not reach the loop; `failed` is set only inside the loop, and `dolphin-jobs` adds `|| true` around the whole fetch. A connection failure, an empty `wealth_params`, or zero rows still ends successfully with no `wealth.fetch_failed`, so a stalled NAV feed goes unnoticed.
- **修法 Fix**
  - 品种列表单独查询；psql 失败或列表为空时报错，写 `wealth.fetch_failed`（`symbol` 为空），退出码 1。
  - The product list is queried on its own; on psql failure or an empty list the command logs `wealth.fetch_failed` (empty `symbol`) and exits 1.
- **验收 Acceptance**
  - `smoke-test.sh`：`products` 为 `1` 和 `[]` 时都失败并写日志。
  - `smoke-test.sh`: `products` of `1` and `[]` both fail and are logged.
- **状态 Status**：已修复 / Fixed — `0710618`；冒烟测试。

#### Should #9 · CI 的 e2e 与发布不是同一个镜像，基础镜像未钉 / e2e and publish use different builds; base images are not pinned

- **位置 Where**：`.github/workflows/ci.yml:89-97`、`:114-127`；`docker/Dockerfile:4-9`
- **问题 Problem**
  - 每个 e2e 分片各自 buildx 构建 `dolphin-cloud:dev`；publish 把 image job 另建的 `ci-<sha>` 重打成 `main`/`sha-<sha>`。两次构建之间基础镜像 tag 可能变化，发布的镜像并没有被 e2e 跑过；Dockerfile 的 GoTrue/PostgREST/Storage/Caddy 用可变 tag，apt 包也未固定，上游被替换无法察觉。
  - Each e2e shard builds `dolphin-cloud:dev` itself; publish re-tags a separately built `ci-<sha>` into `main`/`sha-<sha>`. A base tag can change between the two builds, so the published image is not the one e2e ran; the Dockerfile uses mutable tags for GoTrue, PostgREST, Storage and Caddy and leaves apt packages unpinned, so an upstream replacement goes unnoticed.
- **修法 Fix**
  - 新的 `build` 任务只构建一次，`docker save` 为工作流产物并记下 sha256；`image`、`e2e`、`perf`、`upgrade`、`rollback` 校验后载入同一产物。`image` 推送 `ci-<sha>` 时记下 digest，`publish` 按这个 digest 打 `main`、`sha-<sha>`。Dockerfile 的六个基础镜像钉成 `标签@sha256`，更新办法写在文件开头与 PHASE-1 §9.1。
  - A single `build` job builds once, saves the image as a workflow artifact, and records its sha256; `image`, `e2e`, `perf`, `upgrade` and `rollback` verify and load that same artifact. `image` pushes `ci-<sha>` and records the digest; `publish` tags that digest as `main` and `sha-<sha>`. The Dockerfile pins six base images as `tag@sha256`, with update steps at the top of the file and in PHASE-1 §9.1.
- **验收 Acceptance**
  - CI 46681379207：`image` 推送 `ci-39928b2` 得到 `sha256:d12879cc…`；`publish` 由这个 digest 建出 `main`、`sha-39928b2`（索引 `sha256:aa7b7eb7…`，唯一的清单就是 `d12879cc…`）。
  - CI 46681379207: `image` pushed `ci-39928b2` → `sha256:d12879cc…`; `publish` built `main` and `sha-39928b2` from that digest (index `sha256:aa7b7eb7…`, whose only manifest is `d12879cc…`).
- **状态 Status**：已修复 / Fixed — `0710618`、`b6276a2`；CI 46681379207。

#### Should #10 · 新镜像恢复旧版本备份时既不检测 schema，health 也仍为绿 / An old backup on a new image is neither detected nor reported

- **位置 Where**：`docker/bin/dolphin:52`、`:131-136`、`:294-300`；`docker/supervisord.conf:59-68`；`docker/bin/dolphin-jobs:166-174`
- **问题 Problem**
  - restore 结束后的启动列表不含 migrate；migrate 是 `autorestart=unexpected` 的单次任务，正常退出为 EXITED，health 只拒绝 FATAL/BACKOFF，因此 EXITED 算健康。新镜像恢复旧备份后，站点看起来正常，但新表/新函数缺失，`dolphin-jobs` 的迁移数校验循环失败。
  - The start list after a restore does not include migrate; migrate is an `autorestart=unexpected` one-shot whose normal exit is EXITED, and health rejects only FATAL/BACKOFF, so EXITED counts as healthy. An old backup restored on a new image gives a site that looks fine but lacks new tables and functions, while `dolphin-jobs` loops on its migration-count check.
- **修法 Fix**
  - 解包后用 `pg_restore --data-only` 读出备份的 `app_migrations`，与镜像的迁移文件比对，不一致就在安全备份和停服务之前拒绝：较早的版本提示用那个版本的镜像恢复，再启动本镜像；较新的提示用那个版本的镜像。备份新带 `version` 文件。`dolphin health` 在 `dolphin-migrate` 结束后核对迁移记录与迁移文件，`dolphin status` 新增 `migrations` 一行。
  - After unpacking, the backup's `app_migrations` is read with `pg_restore --data-only` and compared with the image's migration files; a mismatch is refused before the safety backup and before stopping services. An older version is restored on that version's image and this image is started afterwards; a newer one is restored on that image. Backups now carry a `version` file. `dolphin health` compares migration records with migration files after `dolphin-migrate`, and `dolphin status` gains a `migrations` line.
- **验收 Acceptance**
  - `restore-test.sh` 第 7 步：镜像多一个迁移、库多一个迁移两种情况都拒绝且不变；`health` 失败并写出 `missing`/`unknown`；回滚测试照常通过。
  - `restore-test.sh` step 7: an image with one extra migration and a database with one extra migration are both refused with nothing changed; `health` fails and names `missing`/`unknown`; the rollback test still passes.
- **状态 Status**：已修复 / Fixed — `0710618`；`restore-test.sh` 第 7 步。

#### Should #11 · 一次补多天净值时只在最后估值和平仓 / A multi-day catch-up values and liquidates only at the end

- **位置 Where**：`supabase/migrations/20261220000000_wealth_late_day.sql:24-49`；`supabase/migrations/20261224000000_wealth_leverage.sql:84-114`、`:62-77`
- **问题 Problem**
  - `record_wealth_days` 一次插入多天，只调一次 `advance_wealth_navs`；`advance` 循环插完所有净值后才 `revalue_wealth()` + `liquidate_wealth(p_today)`。某天现值触 0、之后反弹的持仓，按天运行会在当天平仓并停止计息，补跑则不平仓、利息继续按“净值的日子”累计。与 PHASE-2「补跑与按时运行完全相同」矛盾。
  - `record_wealth_days` inserts several days and calls `advance_wealth_navs` once; `advance` inserts every NAV before one `revalue_wealth()` + `liquidate_wealth(p_today)`. A holding that touches 0 on an intermediate day and rebounds is liquidated that day when run daily, but not during a catch-up, and its interest keeps accruing for the days already valued. This contradicts PHASE-2's "a catch-up gives what running on time gives".
- **修法 Fix**
  - `advance_wealth_navs` 内层每插入一天的净值，就 `revalue_wealth()` + `liquidate_wealth(v_day)`。
  - Inside `advance_wealth_navs`, each day's NAVs are followed by `revalue_wealth()` + `liquidate_wealth(v_day)`.
- **验收 Acceptance**
  - pgTAP 63：一次取到 3 天、中途触 0 又反弹的 10 倍持仓，在第一天结束时平仓；旧代码上失败、新代码上通过。
  - pgTAP 63: a 3-day catch-up with a 10× holding that touches 0 mid-way is liquidated at the end of the first day; it fails on the old code and passes on the new one.
- **状态 Status**：已修复 / Fixed — `c0ed82c`，迁移 `20261228000000_wealth_jobs.sql`，pgTAP 63。

#### Should #12 · 理财现值与利息的 integer 转换没有上限 / Integer conversion of value and interest overflows

- **位置 Where**：`supabase/migrations/20261224000000_wealth_leverage.sql:52`、`:136`；`supabase/migrations/20261102000400_rpc_fixes.sql:28`
- **问题 Problem**
  - `value_centi` 用 `round(...)::integer`，`start_wealth` 用 `100 * p_amount`。本金 10,000,000（存款单笔上限）、10 倍杠杆、净值较买入涨约 11.5% 时 `100·P·(10r−9)` 超过 2^31−1，抛 22003；本金超过约 21,474,836 时买入那一步就溢出。`run_daily` 在 `advance_wealth_navs → revalue_wealth` 处失败，`job_runs.done_to` 不前进，之后每天在同一持仓上重试仍失败：计息、定期到期、贷款催收全部停摆，该持仓也无法卖出（`end_wealth` 同样走 revalue）。
  - `value_centi` uses `round(...)::integer` and `start_wealth` uses `100 * p_amount`. With the 10,000,000 single-deposit limit, 10× leverage, and a ~11.5% NAV rise, `100·P·(10r−9)` exceeds 2^31−1 and raises 22003; a principal above about 21,474,836 overflows at buy. `run_daily` then fails in `advance_wealth_navs → revalue_wealth`, `job_runs.done_to` stops advancing, and every later day retries the same holding and fails: interest, term maturity and loan collection all stop, and the holding cannot be sold (`end_wealth` also revalues).
- **修法 Fix**
  - `value_centi`、`interest_centi` 改 `bigint`；卖出的盈亏、`check_balances` 的合计、冲正卖出时的零头也用 `bigint`。单笔理财买入最多 1,000,000 HTB（`INVALID_AMOUNT`，`{"max":1000000}`），保证本金 × 倍数在 integer 范围内；现值与利息本身随净值增长，不再受 integer 限制。
  - `value_centi` and `interest_centi` become `bigint`, as do the sale gain, `check_balances` totals, and the reversal's odd amount. A single wealth buy is capped at 1,000,000 HTB (`INVALID_AMOUNT`, `{"max":1000000}`), keeping principal × leverage within integer range; value and interest themselves grow with NAV and are no longer bounded by integer.
- **验收 Acceptance**
  - pgTAP 63：1,000,000 HTB、10 倍、净值 3.1 时现值 22,000,000 HTB，照常估值、卖出，对账无差异；pgTAP 67：这笔卖出由银行管理员冲正，理财恢复为原现值。客户端买入输入上限 1,000,000。
  - pgTAP 63: 1,000,000 HTB at 10× with NAV 3.1 (value 22,000,000 HTB) is valued and sold normally with no reconciliation difference; pgTAP 67: that sale is reversed by the bank admin and the holding returns to its original value. The client caps the buy input at 1,000,000.
- **状态 Status**：已修复 / Fixed — `c0ed82c`、`a29607a`；迁移 `20261228000000_wealth_jobs.sql`、`20261228000300_wealth_reversal_bigint.sql`；pgTAP 63、67。

#### Should #13 · 定时任务与柜台卖出/注销的加锁顺序相反，可死锁 / Jobs and the counter lock in opposite order and can deadlock

- **位置 Where**：`supabase/migrations/20261224000000_wealth_leverage.sql:49-57`、`:113-114`、`:162`；`supabase/migrations/20261218000200_wealth_interface.sql:140`、`:209-218`；`supabase/migrations/20261220000500_close_accounts_lock.sql:58`
- **问题 Problem**
  - 任务先 `UPDATE wealth_holdings`（隐式行锁），再经 `liquidate_wealth → end_wealth` 锁 `accounts`；柜台卖出/注销先 `lock_account` 锁账户，再 `holding for update` 锁持仓。锁序相反，15:30 估值与柜台卖出同一学生持仓并发时抛 40P01，一方回滚（柜员 500，任务整日失败）。
  - The jobs update `wealth_holdings` first (implicit row lock), then lock `accounts` via `liquidate_wealth → end_wealth`; the counter's sale or closure locks the account with `lock_account` first, then the holding. With opposite order, a 15:30 valuation and a counter sale of the same student's holding can raise 40P01 and roll one side back (the teller gets a 500, the job fails for the day).
- **修法 Fix**
  - 新增 `app_private.lock_wealth_accounts()`，按 `student_no` 顺序锁住所有持有中理财的账户，再动持仓；估值与 `correct_wealth_day` 都先调用它，与 `close_accounts` 和柜台保持同序。
  - `app_private.lock_wealth_accounts()` locks the accounts of every student with an open holding in `student_no` order before touching holdings; valuation and `correct_wealth_day` call it first, matching `close_accounts` and the counter.
- **验收 Acceptance**
  - pgTAP 64：两个连接模拟，柜台先锁账户、估值再锁持仓，不认为死锁；旧代码上同一用例死锁，新代码等待后完成估值与平仓。
  - pgTAP 64: two connections; the counter locks the account, then valuation locks the holding, with no deadlock; the old code deadlocks on the same case, the new code waits and then values and liquidates.
- **状态 Status**：已修复 / Fixed — `c0ed82c`，迁移 `20261228000000_wealth_jobs.sql`，pgTAP 64。

#### Should #19 · 新增金融功能的测试缺口 / Test gaps in the new financial features

- **位置 Where**：`supabase/tests/62_wealth_correct.sql:136-147`；`supabase/tests/47_wealth_products.sql:180-190`
- **问题 Problem**
  - 62 只断言更正当天的 change 与 inferred 列表，不断言次日 change/NAV，抓不到 Must #1；47 把“按昨日净值买入”写成期望；没有“补跑多天中途触 0”“大额 `pay_out`”“估值与卖出并发”“大额卖出冲正”“声明大文件占配额”“按 IP 锁定”的用例。
  - 62 asserts only the corrected day's change and the inferred list, not the next day's change/NAV, so it cannot catch Must #1; 47 encodes "buy at yesterday's NAV" as the expectation; there are no cases for a multi-day catch-up touching 0, a large `pay_out`, concurrent valuation and sale, reversal of a large sale, declared large sends against the quota, or IP-scoped lockout.
- **修法 Fix**
  - 随各修复补 pgTAP 63（账务、补跑、找零上限、大额估值、幂等学号）、64（锁序）、65（传输空间、登录锁定）、67（大额卖出冲正）；39、57 随传输空间新规则更新；前端补 `client/e2e/audit-1201.spec.ts`。
  - Each fix lands with its tests: pgTAP 63 (ledger, catch-up, payout cap, large valuation, idempotent student check), 64 (lock order), 65 (transfer space, sign-in lockout), 67 (large-sale reversal); 39 and 57 follow the new transfer-space rules; the client adds `client/e2e/audit-1201.spec.ts`.
- **验收 Acceptance**
  - 63、64 在旧镜像（`7d6dbfa`）上失败、新镜像上通过；65、67 在对应迁移之后通过；`audit-1201.spec.ts` 覆盖 #14～#18 并在新代码上通过。
  - 63 and 64 fail on the old image (`7d6dbfa`) and pass on the new one; 65 and 67 pass after their migrations; `audit-1201.spec.ts` covers #14–#18 and passes on the new code.
- **状态 Status**：已补 / Covered — `c0ed82c`、`5e75dbb`、`a29607a`；pgTAP 63、64、65、67；e2e `audit-1201.spec.ts`。

### 3.3 Should：对外暴露面 / Should: external exposure

#### Should #20 · 匿名只声明大文件就能占满传输配额 / Declared large sends alone can exhaust the transfer quota

- **位置 Where**：`supabase/migrations/20261221000000_transfer_text.sql:61-66`；清理任务 `supabase/migrations/20261208000000_public_pages.sql:283-296`
- **问题 Problem**
  - `create_transfer` 的配额按 `transfers.total` 的“声明大小”求和，未完成的 transfer 也算；插入时只写声明大小，不需要上传任何字节。匿名者创建 26 个“每个 200MB”的 transfer 即可超过 5GB，在它们创建后的 2 小时内，所有人 `create_transfer` 都返回 `STORAGE_FULL`。每 IP 每小时可创建 10 个，3 个 IP 就能维持；不需要账号即可让公开取件对全校不可用。
  - `create_transfer` sums the declared `transfers.total`, including unfinished transfers; the row records only the declared size, and uploading no bytes is enough. An anonymous user can create 26 transfers of 200 MB each to exceed 5 GB, making every `create_transfer` return `STORAGE_FULL` for the next 2 hours. At 10 per IP per hour, 3 IPs sustain it: a low-cost denial of service on public file transfer, with no account needed.
- **修法 Fix**
  - 5 GB 只计“未到期、已有取件码的 transfer 合计”与“2 小时内未完成发送的已上传文件（Storage 的实际大小）”，由 `app_private.transfer_space()` 计算；`finish_transfer` 分配取件码前再核一次“未到期取件 + 这次”，超过时 `STORAGE_FULL`，文件保留到 2 小时期满。只声明不上传不占空间；两个并发发送只有先完成的拿到码，腾出空间后另一个再完成。
  - The 5 GB counts only unexpired transfers with a code, plus the actual Storage size of files already uploaded to sends within their 2 hours, computed by `app_private.transfer_space()`; `finish_transfer` rechecks "unexpired transfers + this one" before giving a code, returning `STORAGE_FULL` if it does not fit, with files kept until the 2 hours expire. Declaring reserves nothing; of two concurrent sends only the first to finish gets a code, and the other finishes after space is freed.
- **验收 Acceptance**
  - pgTAP 65：3 个 IP 声明 6 GB 后别人照常发送；已传的按实际大小计、过 2 小时不计；两个并发发送只有先完成的拿到码，腾出空间后后者再完成；39、57 按新规则更新。
  - pgTAP 65: after 3 IPs declare 6 GB, others still send; uploaded bytes count at actual size and stop counting after 2 hours; of two concurrent sends only the first gets a code, the other finishes after space is freed; 39 and 57 follow the new rules.
- **状态 Status**：已修复 / Fixed — `5e75dbb`，迁移 `20261229000000_transfer_space.sql`，pgTAP 65。

#### Should #21 · 已知登录名可被持续锁定，正确密码也被拒 / A known login can be locked out continuously, even with the right password

- **位置 Where**：`supabase/migrations/20261102000800_login_hook_no_user.sql:15-18`、`:30-40`
- **问题 Problem**
  - 登录 hook 先看 `locked_until`，锁定期间不看 `valid` 直接 reject；失败计数只按 `event.user_id`，没有按 IP 的计数。登录名是学号或工号，同学和界面都能知道；攻击者每 15 分钟发 5 次错密码，就能让一个教师或银行管理员账号一直处于锁定态，本人输入正确密码也被拒，依赖 teacher 身份的柜台操作因此无法进行。
  - The sign-in hook checks `locked_until` first and rejects during a lock without checking `valid`; failures are counted only by `event.user_id`, never by IP. Login names are student or staff numbers, visible to classmates and the UI; an attacker sending 5 wrong passwords every 15 minutes can keep a teacher or bank-admin account locked, rejecting even the owner's correct password, so teacher-only counter operations stop.
- **修法 Fix**
  - 按“账号 + 来源 IP”计数和锁定：IP 取自 Auth 钩子事件的 `metadata.ip_address`（Caddy 设置的 `X-Forwarded-For`）；同一 IP 15 分钟内输错 5 次只锁这个 IP 15 分钟，其他 IP 输对照常登录；输对只清本 IP 的计数；`reset_password`、`reissue_passwords`、`dolphin reset-admin` 清所有 IP；`login.failed`、`login.locked` 记下 `ip`；`bind_salary_account` 的学生密码按调用者 IP 同样计数。共用出口 IP 下的人仍可能把账号在该出口锁 15 分钟，本人换网络即可登录（已确认取舍）。
  - Count and lock by account plus source IP: the IP is the Auth hook event's `metadata.ip_address` (Caddy's `X-Forwarded-For`); 5 wrong passwords from one IP within 15 minutes lock that IP for 15 minutes only, and the same account from another IP still signs in; a correct password clears that IP's count; `reset_password`, `reissue_passwords` and `dolphin reset-admin` clear every IP; `login.failed` and `login.locked` record the IP; `bind_salary_account` counts the caller's IP the same way. People behind a shared egress IP can still lock the account on that egress for 15 minutes; the owner signs in from another network (accepted trade-off).
- **验收 Acceptance**
  - pgTAP 65：一个 IP 锁定后另一个 IP 照常登录、各 IP 分别计数、重置清除全部、日志带 IP、绑定工资账户按 IP 锁定；09、11、06 不变通过；冒烟测试经 HTTPS 验证锁定。
  - pgTAP 65: after one IP is locked another IP signs in, each IP counts separately, a reset clears all, logs carry the IP, and salary-account binding locks per IP; 09, 11 and 06 pass unchanged; smoke verifies lockout over HTTPS.
- **状态 Status**：已修复 / Fixed — `5e75dbb`、`490680f`；迁移 `20261229000100_login_source_lock.sql`；pgTAP 65；冒烟测试。

### 3.4 Should：前端可用性 / Should: client usability

#### Should #14 · 文件上传没有超时和中止，一次断网锁死页面 / Uploads have no timeout or abort, so one stall locks the page

- **位置 Where**：`client/src/app/transfer.tsx:83-93`、`:153`、`:301`、`:328-332`、`:344`、`:142-147`
- **问题 Problem**
  - `put()` 只挂 `onload`/`onerror`，没有 `timeout`、`onabort` 或 `abort`；上传中断、锁屏、代理断流时 Promise 不 settle，`busy`/`locked` 一直为真，文件选择、重试、文本框全部禁用，`beforeunload` 还阻止关闭。页面没有其他出口，只能强刷。
  - `put()` attaches only `onload`/`onerror`; there is no `timeout`, `onabort`, or `abort`. A stalled upload, lock screen, or broken proxy never settles the Promise, so `busy`/`locked` stay true and file selection, retry, and the text box are disabled; `beforeunload` also blocks closing. The page has no other exit but a hard refresh.
- **修法 Fix**
  - 上传 30 秒没有进度就按“未上传”结束，处理 `onabort`；只有真正在上传时才在 `beforeunload` 拦截。文件已传完、`finish_transfer` 返回 `STORAGE_FULL` 时保留文件并提供「再生成取件码」，不提示重传。
  - An upload with no progress for 30 seconds ends as not uploaded; `onabort` is handled; only a real in-flight upload is guarded on unload. When the bytes are up but `finish_transfer` returns `STORAGE_FULL`, the files are kept and the page offers 再生成取件码 instead of asking for a retransfer.
- **验收 Acceptance**
  - `client/e2e/audit-1201.spec.ts`（含 `STORAGE_FULL` 时保留已上传）；`npm --prefix client run typecheck`、`lint`、`test`。
  - `client/e2e/audit-1201.spec.ts` (including keeping uploaded bytes on `STORAGE_FULL`); `npm --prefix client run typecheck`, `lint` and `test`.
- **状态 Status**：已修复 / Fixed — `490680f`；`audit-1201.spec.ts`。

#### Should #15 · 全站没有错误边界，一个空引用就白屏 / No error boundary: one null reference blanks the page

- **位置 Where**：`client/src/app/_layout.tsx:20-26`；典型触发 `client/src/app/admin/wealth.tsx:257`、`:274`
- **问题 Problem**
  - 根布局只有 QueryClientProvider > SessionProvider > Slot，没有 ErrorBoundary。理财页打开登记抽屉后商品被删/下架，`products.find(...)!` 得到 undefined，`:274` 的 `product.name` 抛 TypeError，整棵树卸载成白屏。同类非空断言在 40 多个页面存在。
  - The root layout is only QueryClientProvider > SessionProvider > Slot, with no ErrorBoundary. On the wealth page, if the product is deleted or delisted while the drawer is open, `products.find(...)!` is undefined and `product.name` at `:274` throws, unmounting the whole tree to a white screen. Similar non-null assertions exist on 40+ pages.
- **修法 Fix**
  - 用 Expo Router 每页的错误边界 `unstable_screenErrorBoundary={PageFailed}` 加一层 class `ErrorBoundary` 包住布局：页面抛错时在壳内显示「页面出错了」与「重新加载」，导航保留；`admin/wealth.tsx` 的非空断言改为空值分支。
  - Expo Router's per-page boundary `unstable_screenErrorBoundary={PageFailed}` plus a class `ErrorBoundary` around the layouts: a throwing page shows 「页面出错了」 and 「重新加载」 inside the shell with navigation intact; the non-null assertion in `admin/wealth.tsx` becomes a null branch.
- **验收 Acceptance**
  - `audit-1201.spec.ts` #15；typecheck、lint。
  - `audit-1201.spec.ts` #15; typecheck and lint.
- **状态 Status**：已修复 / Fixed — `490680f`；`audit-1201.spec.ts` #15。

#### Should #16 · 多标签页共用一个会话键，后登录顶掉前一个 / Tabs share one session key, so a later sign-in replaces an earlier identity

- **位置 Where**：`client/src/lib/supabase.ts:21`、`:22-33`、`:42-50`；`client/src/lib/session.tsx:24-29`；`client/src/lib/accounts.ts:37-51`
- **问题 Problem**
  - `storageKey` 全站单一；登录时按“是否保存登录”写 `localStorage` 或 `sessionStorage`，并删掉另一处；模块加载即 `keepSession()`。两个标签页分别登录且都保存时，后登录者占据 `localStorage`，先登录者刷新后变成后者的身份；若后者未保存，先登录者刷新会掉回账号列表。
  - `storageKey` is global; signing in writes either `localStorage` or `sessionStorage` depending on "save on this device" and deletes the other; `keepSession()` runs on module load. With two tabs signed in to different accounts and both saved, the later sign-in takes `localStorage`, and the earlier tab refreshes into the later identity; if the later one is unsaved, the earlier tab falls back to the account list.
- **修法 Fix**
  - 每个账号的会话单独存放（`dolphin.session:<账号 id>`），当前标签页的账号记在 `sessionStorage` 的 `dolphin.tab`，新标签页沿用最近一次登录的账号（`dolphin.last`）；别的标签页退出这个账号时，本标签页回到切换账号页并提示「这个账号已在其他页面退出」。本机多账号的完整规则见 PHASE-1 §7.4。
  - Each account's session is stored separately (`dolphin.session:<account id>`); the current tab's account is in `sessionStorage` under `dolphin.tab`, and a new tab inherits the most recent account (`dolphin.last`). When another tab signs this account out, this tab returns to the switch-account page with 「这个账号已在其他页面退出」. The full multi-account rules are in PHASE-1 §7.4.
- **验收 Acceptance**
  - `audit-1201.spec.ts` #16；PHASE-1 §7.4 写明规则和已知限制。
  - `audit-1201.spec.ts` #16; PHASE-1 §7.4 states the rules and known limitations.
- **状态 Status**：已修复 / Fixed — `490680f`；`audit-1201.spec.ts` #16；PHASE-1 §7.4。

#### Should #17 · 在线提交超时转入离线队列时，队列再失败就没有回执 / A failed offline queue leaves no receipt after an online timeout

- **位置 Where**：`client/src/components/Business.tsx:243-264`
- **问题 Problem**
  - 在线提交超时后调用 `queue()`；如果队列写入也失败（配额满、无痕模式、存储被禁），异常二次抛出，`finish(null)` 没有执行，页面不给回执。柜员以为业务已登记，实际本地和服务器都没有记录。
  - After an online submit times out, `queue()` is called; if the queue write also fails (quota full, private mode, storage disabled), the exception escapes again and `finish(null)` never runs, so no receipt is shown. The teller believes the business is recorded, but neither the device nor the server has it.
- **修法 Fix**
  - `queue()` 再包一层 `try/catch`；存不下时弹层不关，明确显示“未保存”及重试按钮，保留已输入的张数与金额，不给回执。
  - `queue()` gets its own `try/catch`; when the deposit cannot be stored, the sheet stays open, states that it was not recorded, keeps the entered notes and amount, and its button retries. No receipt is shown.
- **验收 Acceptance**
  - `audit-1201.spec.ts` #17；单测与 typecheck。
  - `audit-1201.spec.ts` #17; unit tests and typecheck.
- **状态 Status**：已修复 / Fixed — `490680f`；`audit-1201.spec.ts` #17。

#### Should #18 · 名册导入没有文件大小与行数上限 / Roster import has no file-size or row cap

- **位置 Where**：`client/src/app/admin/students/import.tsx:45-56`
- **问题 Problem**
  - 直接 `X.read(await file.arrayBuffer())`，之前不检查 `file.size`，之后也不限制行数；`sheet_to_json` 在主线程同步执行两次。误选几十 MB 的表格会长时间无响应，甚至 OOM。
  - It calls `X.read(await file.arrayBuffer())` without checking `file.size` first and without a row cap afterwards; `sheet_to_json` runs twice synchronously on the main thread. Picking a tens-of-MB workbook hangs the page, possibly to OOM.
- **修法 Fix**
  - 读取前限制 5 MB、数据行 5,000 行，超出直接提示；上限内主线程可接受，因此不引入 Worker（Expo 网页版没有现成打包方式）。
  - Reject files over 5 MB and workbooks over 5,000 data rows before reading. Within those limits the main thread is acceptable, so no Worker is added (Expo web has no ready bundling path for one).
- **验收 Acceptance**
  - `audit-1201.spec.ts` #18；`client/src/lib/roster.test.mjs`。
  - `audit-1201.spec.ts` #18; `client/src/lib/roster.test.mjs`.
- **状态 Status**：已修复 / Fixed — `490680f`；`audit-1201.spec.ts` #18；`roster.test.mjs`。

### 3.5 Nice

#### Nice #22 · `buy_wealth` 的幂等分支不核对持有人学号 / `buy_wealth`'s idempotent branch does not check the holder's student number

- **位置 Where**：`supabase/migrations/20261224000000_wealth_leverage.sql:203-232`
- **问题 Problem**
  - 按 `p_id` 查到持有后直接返回 `wealth_result`，没有校验 `student_no`。柜员传入其他学生的持有 UUID 可以读到该持有的金额、产品等摘要。需要知道 UUID，柜员本来也能办理该学生业务，危害低。
  - After finding a holding by `p_id` it returns `wealth_result` without checking `student_no`. A teller passing another student's holding UUID can read that holding's amount and product summary. A UUID is needed and the teller can serve that student anyway, so the risk is low.
- **修法 Fix**
  - 持有人的 `student_no` 与参数不一致时返回 `INVALID_INPUT`（`field: id`）。
  - When the holder's `student_no` differs from the argument, return `INVALID_INPUT` with `field: id`.
- **验收 Acceptance**
  - pgTAP 63：另一位学生的 id 返回 `INVALID_INPUT`（`field: id`）。
  - pgTAP 63: another student's id returns `INVALID_INPUT` (`field: id`).
- **状态 Status**：已修复 / Fixed — `c0ed82c`；pgTAP 63。

#### Nice #23 · 文档没有说明恢复到旧备份后需要补迁移 / The docs omit migrating after restoring an old backup

- **位置 Where**：`docs/development/PHASE-1.md:918`
- **问题 Problem**
  - restore 本身不跑 migrate，恢复到旧版本备份后用当前镜像启动不会自动补迁移；文档只写“启动”，运维按文档操作会以为完成，实际业务函数可能缺失。
  - Restore does not run migrate, and starting the current image after restoring an older backup does not fill migrations in; the docs only say "start", so an operator following them believes the job is done while business functions may be missing.
- **修法 Fix**
  - PHASE-1 §9.5 新增「恢复其他版本的备份」：较早版本的备份在那个版本的镜像里恢复，再启动当前镜像完成迁移；较新的备份用较新版本的镜像。与 #10 的检测互相印证，不提供恢复后自动迁移。
  - PHASE-1 §9.5 gains "恢复其他版本的备份": an older backup is restored on that version's image and the current image is started to migrate; a newer backup uses the newer image. This matches the #10 check, and restore never auto-migrates.
- **验收 Acceptance**
  - 文档与 `restore-test.sh` 第 7 步、rollback 测试一致；`dolphin status` 显示 `migrations`。
  - The docs match `restore-test.sh` step 7 and the rollback test; `dolphin status` shows `migrations`.
- **状态 Status**：已修复 / Fixed — `0710618`；PHASE-1 §9.5。

## 4. 测试与验收 / Tests and Acceptance

| 检查 Check | 命令 Command | 结果 Result |
| --- | --- | --- |
| 数据库 / Database | `docker/db-test.sh dolphin-cloud:be46`（61 个 pgTAP 文件）/ 61 pgTAP files | 全部通过，含 63、64、65；67 由后续 `a29607a` 补上 / all pass, including 63, 64, 65; 67 follows in `a29607a` |
| 冒烟 / Smoke | `docker/smoke-test.sh dolphin-cloud:be46` | 通过，含 `jobs fetch` 读不出品种、HTTPS 登录锁定 / pass, including the unreadable-product fetch and HTTPS lockout |
| 恢复 / Restore | `docker/restore-test.sh dolphin-cloud:be46` | 13 项通过（秘密文件缺键、补做备份、备份中途失败、并发、恢复中途停容器、其他版本备份）/ all 13 pass |
| 端到端 / End to end | `E2E_SHARDS=3 docker/e2e-test.sh dolphin-cloud:be46` | 250 条全部通过（83 + 80 + 87）/ all 250 pass |
| 升级与回滚 / Upgrade and rollback | `docker/upgrade-test.sh 85d540a`、`docker/rollback-test.sh 85d540a` | 通过 / pass |
| 客户端 / Client | `npm --prefix client run typecheck`、`lint`、`test` | 通过；新增 `audit-1201.spec.ts`、`roster.test.mjs` 等 / pass; new `audit-1201.spec.ts`, `roster.test.mjs` |
| 持续集成 / CI | CI 46681379207（`39928b2`） | build、image（pgTAP、冒烟、恢复）、e2e 1～4 全部通过，publish 按测过的 digest 打标签 / all pass; publish tags the tested digest |
| 持续集成 / CI | CI 46820524648（`dc8b893`） | e2e 与镜像通过；check 只被 `ws` 的 GHSA-37g9-w4hg-h9qr 挡下，与本次修复无关；`89e0ab1` 升级 `ws` 后 / e2e and image pass; check blocked only by the `ws` advisory, unrelated; fixed by `89e0ab1` |
| 持续集成 / CI | CI 46862255677（`89e0ab1`） | 全部通过并已发布 / all pass and published |
| 正式环境 / Production | 12 月 2 日 12:43 升级 `c23fcb6`、18:46 升级 `89e0ab1` | healthy；迁移 107 → 113；`dolphin check`、`status`、`health` 通过；主要页面 200 / healthy; migrations 107 → 113; checks pass; main pages 200 |
| 正式演练 / Production drill | 12 月 2 日 13:16，恢复中途 `docker kill` | 重启日志 `a restore was stopped midway; putting Storage's files right`，计数不变 / restart recovers, counts unchanged |

说明 / Notes:

- 审查时本机没有 Docker 和浏览器，pgTAP、冒烟、e2e、restore、upgrade/rollback 都没有实际运行；上表的结果来自修复期间的本地运行、CI 和正式服务器演练，补上了审查的 Not checked。
  - The audit machine had neither Docker nor a browser, so pgTAP, smoke, e2e, restore and upgrade/rollback were not actually run; the results above come from local runs during the fixes, CI, and the production drill, closing the audit's Not checked list.
- 前端修复由下一次发布带上：`89e0ab1` 的 CI 全绿并已发布，正式服务器已升级。
  - The client fixes went out with the next release: `89e0ab1` CI was green and published, and production was upgraded.

## 5. 发布、回滚与风险 / Release, Rollback and Risks

- 新增 6 个迁移：`20261228000000_wealth_jobs.sql`、`20261228000100_wealth_correct_closed_day.sql`、`20261228000200_cash_payout_limit.sql`、`20261228000300_wealth_reversal_bigint.sql`、`20261229000000_transfer_space.sql`、`20261229000100_login_source_lock.sql`。升级时由 `dolphin-migrate` 自动执行，正式服务器从 107 个迁移到 113 个。
  - Six migrations are added: `20261228000000_wealth_jobs.sql`, `20261228000100_wealth_correct_closed_day.sql`, `20261228000200_cash_payout_limit.sql`, `20261228000300_wealth_reversal_bigint.sql`, `20261229000000_transfer_space.sql`, `20261229000100_login_source_lock.sql`. `dolphin-migrate` applies them on upgrade; production went from 107 to 113 migrations.
- 发布顺序：后端先发（`c23fcb6`），前端文案与交互随后发（`89e0ab1`）。新上限在旧客户端上按通用错误显示，办理不受影响；前端发布后，取款、兑换和理财买入写明上限，文件传输在 `finish_transfer` 返回 `STORAGE_FULL` 时保留已上传文件并提示「再生成取件码」。
  - Release order: backend first (`c23fcb6`), then client wording and behavior (`89e0ab1`). On an older client the new caps show as a generic error and business still works; after the client release, withdrawals, exchange and wealth buys state their caps, and file transfer keeps the uploaded bytes on `finish_transfer`'s `STORAGE_FULL` and offers 再生成取件码.
- 升级前先 `dolphin backup`，旧镜像另存标签；没有迁移的升级可直接切回旧镜像，有迁移的升级要回滚时，用旧镜像恢复升级前的备份。
  - Run `dolphin backup` before upgrading and tag the old image. An upgrade without migrations can switch back directly; an upgrade with migrations rolls back by restoring the pre-upgrade backup with the old image.
- 恢复其他版本的备份一律拒绝，不在恢复里自动迁移：较早的备份在那个版本的镜像里恢复，再启动当前镜像完成迁移；这是为了不让回滚流程被自动迁移破坏。
  - A backup from another version is always refused, and restore never auto-migrates: an older backup is restored on that version's image, then the current image is started to migrate. This keeps the rollback path from being broken by an automatic migration.
- 风险与缓解 / Risks and mitigations:
  - 现金付出一笔超过 100,000 HTB 要分笔；取款单笔限额可设到 1,000,000 HTB，超过 100,000 HTB 的取款需要柜员分笔办理，客户端已写明。
    - A cash payout above 100,000 HTB must be split; the withdrawal limit can be set to 1,000,000 HTB, so withdrawals above 100,000 HTB are handled in separate operations, and the client states this.
  - 登录锁定按“账号 + 来源 IP”：共用出口 IP 下的人仍可能把某账号在该出口锁 15 分钟，本人换一个网络即可登录。
    - Lockout is per account plus source IP: people behind a shared egress can still lock an account on that egress for 15 minutes; the owner signs in from another network.
  - 新标签页沿用最近一次登录的账号；本机多账号的边界写在 PHASE-1 §7.4，不按“一个浏览器一个身份”使用。
    - A new tab inherits the most recently signed-in account; the multi-account boundaries are in PHASE-1 §7.4, and the browser is not treated as one identity.
  - 基础镜像 digest 需人工定期更新（建议每月一次，或引入 Dependabot）；apt 包随 Postgres 基础镜像的 Debian 源，不单独钉版本。
    - Base-image digests need manual periodic updates (monthly recommended, or Dependabot); apt packages follow the Postgres base image's Debian source and are not pinned individually.
  - 名册导入限 5 MB、5,000 行后仍在主线程解析；上限内可接受，超过时明确提示，不引入 Worker。
    - Roster import still parses on the main thread within 5 MB and 5,000 rows; that is acceptable, larger files are refused with a clear message, and no Worker is added.

## 6. 已确认取舍 / Accepted Trade-offs

以下条目已在 ACCEPTANCE.md 2026-11-11、2026-11-28 与本次修复中确认，不再作为缺陷；修复计划不重开。

The following are accepted in ACCEPTANCE.md (2026-11-11, 2026-11-28) and during these fixes, and are no longer findings; this plan does not reopen them.

- 4 位取件码，只按来源 IP 限速；文件传输不用于含个人信息的文件；取件后下载签名 URL 到 7 天到期。
  - 4-digit pickup codes with IP-only rate limiting; file transfer is not used for personal information; a signed download URL lasts until its 7-day expiry.
- 理财买卖按最近已计入净值成交，收盘后到净值写入前存在价差；10 倍杠杆把窗口收益放大约 10 倍，产品方维持现状，不设上限。
  - Wealth buys and sells execute at the latest recorded NAV, so a price window exists between the close and the NAV write; 10× leverage amplifies the window gain about 10×, and the product owner keeps this rule without a cap.
- 补登行情按休市计入后不回头改；`correct_wealth_day` 是对此的补充，不再要求自动回填。
  - A backfilled market day is counted as closed and not changed retroactively; `correct_wealth_day` is the supplement, and no automatic backfill is required.
- 离线存款按柜台实际收款日记账；补签也要求开启考勤；离线存款只能由登记柜员上传，换班后不能代传。
  - Offline deposits are booked on the counter's actual cash day; a late signature also requires attendance to be open; only the teller who registered an offline deposit can upload it, not a later shift.
- 8 位任意字符密码；备份未加密只警告；`closed_logins` 可查任意账号 ID；第 5 次输错才提示锁定；暂不做前端错误上报。
  - 8-character passwords of any characters; unencrypted backups only warn; `closed_logins` can look up any account id; lockout is mentioned only at the fifth wrong password; no client error reporting yet.
- 恢复其他版本的备份一律拒绝，不提供“恢复后自动迁移”。
  - Backups from another version are always refused; there is no "auto-migrate after restore" option.
- 一笔现金付出超过 100,000 HTB 不办理、不自动拆分，与 `cash_plan` 的上限一致。
  - A cash payout above 100,000 HTB is refused rather than split, matching `cash_plan`'s cap.
- 登录锁定按“账号 + 来源 IP”，不做账号整体锁定，避免任何人把本人挡在门外。
  - Lockout is per account plus source IP rather than account-wide, so nobody can keep the owner out entirely.

## 7. 遗留事项 / Follow-ups

- 23 条审查项已全部关闭，没有未完成的修复。
  - All 23 audit findings are closed; no fix remains open.
- 基础镜像 digest 的定期更新仍是运维事项：可以人工每月核对，或新增 `.github/dependabot.yml` 自动提醒。
  - Periodic base-image digest updates remain an operational task: check monthly by hand, or add `.github/dependabot.yml` for reminders.
- 备份加密（age）与密钥保管流程不在本次修复范围；备份未加密只警告是已确认取舍。
  - Backup encryption (age) and key custody are outside this fix's scope; warning-only for unencrypted backups is an accepted trade-off.
- 恢复中途停容器的演练已在正式服务器完成一次，后续按运维节奏复跑；`restore-test.sh` 每次改动恢复脚本都要跑。
  - The interrupted-restore drill has been run once on production and should be repeated on the operations cadence; `restore-test.sh` runs with every restore-script change.

## 8. 状态总表 / Status Ledger

| # | 优先级 Priority | 条目 Item | 提交 Commit | 验证 Evidence | 状态 Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Must | 补登后次日重复计入 / corrected closed day counted twice | `c0ed82c` | pgTAP 63 | 已修复 / Fixed |
| 2 | Must | 现金付出与找零无上限 / no cash payout cap | `c0ed82c` | pgTAP 63 | 已修复 / Fixed |
| 3 | Should | 恢复中途被停 / restore stopped midway | `0710618` | restore-test 5、6；正式演练 / production drill | 已修复 / Fixed |
| 4 | Should | 备份失败残留与 `status` / failed backup debris | `0710618`、`39928b2`、`dc8b893` | restore-test 1b | 已修复 / Fixed |
| 5 | Should | 备份与恢复互斥 / backup vs restore lock | `0710618` | restore-test 4 | 已修复 / Fixed |
| 6 | Should | 秘密文件原子写入 / atomic secrets file | `0710618` | restore-test 0 | 已修复 / Fixed |
| 7 | Should | 停机后补做备份 / catch-up backup | `0710618` | restore-test | 已修复 / Fixed |
| 8 | Should | `jobs fetch` 静默失败 / silent fetch failure | `0710618` | smoke | 已修复 / Fixed |
| 9 | Should | e2e 与发布同一镜像 / tested image is published | `0710618`、`b6276a2` | CI 46681379207 | 已修复 / Fixed |
| 10 | Should | 新镜像恢复旧备份 / old backup on new image | `0710618` | restore-test 7 | 已修复 / Fixed |
| 11 | Should | 补多天漏平仓 / multi-day liquidation | `c0ed82c` | pgTAP 63 | 已修复 / Fixed |
| 12 | Should | 现值与利息溢出 / value and interest overflow | `c0ed82c`、`a29607a` | pgTAP 63、67 | 已修复 / Fixed |
| 13 | Should | 任务与柜台死锁 / job and counter deadlock | `c0ed82c` | pgTAP 64 | 已修复 / Fixed |
| 14 | Should | 上传无超时 / upload stall | `490680f` | `audit-1201.spec.ts` | 已修复 / Fixed |
| 15 | Should | 无错误边界 / no error boundary | `490680f` | `audit-1201.spec.ts` #15 | 已修复 / Fixed |
| 16 | Should | 多标签页顶掉身份 / tabs replace each other | `490680f` | `audit-1201.spec.ts` #16；PHASE-1 §7.4 | 已修复 / Fixed |
| 17 | Should | 离线队列失败无回执 / no receipt when queueing fails | `490680f` | `audit-1201.spec.ts` #17 | 已修复 / Fixed |
| 18 | Should | 导入无上限 / roster import caps | `490680f` | `audit-1201.spec.ts` #18；`roster.test.mjs` | 已修复 / Fixed |
| 19 | Should | 测试缺口 / test gaps | `c0ed82c`、`5e75dbb`、`a29607a` | pgTAP 63、64、65、67 | 已补 / Covered |
| 20 | Should | 声明大文件占满配额 / declared sends fill quota | `5e75dbb` | pgTAP 65 | 已修复 / Fixed |
| 21 | Should | 已知登录名可被锁定 / known login locked out | `5e75dbb`、`490680f` | pgTAP 65；smoke | 已修复 / Fixed |
| 22 | Nice | 幂等分支不核对学号 / idempotent branch ignores student | `c0ed82c` | pgTAP 63 | 已修复 / Fixed |
| 23 | Nice | 旧备份恢复文档 / old-backup restore docs | `0710618` | PHASE-1 §9.5 | 已修复 / Fixed |
