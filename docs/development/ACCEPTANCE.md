# 海豚云 · 第一阶段验收记录

对照 [PHASE-1.md](PHASE-1.md) §12.2 的验收标准，逐条写明证据。PHASE-1.md 里只勾选完全验证过的条目。

## 2026-12-21 · 正式服务器升级到 81178b7（存折版印章排版）

- **本次运行**：镜像 `ghcr.io/hy916-cn/dolphin-cloud:main`，镜像 ID `sha256:89c22fc3152937000a03270faf491c3abe7b51b9c94374276813a4c222049db7`（amd64），版本 `81178b7632276961685412f0cf58e4d909d9e328`，该提交的 CI 全部通过后发布。相对 2ad11bd 只改前端与许可证、README 文档，没有迁移：存折版“我的”页的预留印鉴改为每个字一个元素、网格排列，修复 Windows Chrome 上印章文字排成一行。镜像经本机传到服务器，一次成功。
- **升级**：替换前手动备份 `dolphin-20261221-131911.tar.gz.age`，`dolphin check` 通过；沿用全部参数（含 `DOLPHIN_PROXY_PROTOCOL`）；约 15 秒变为 healthy。回滚标签 `dolphin-cloud:prev-2ad11bd`，旧容器 `dolphin-cloud-old`（已停止）。
- **核对**：`dolphin health`、`dolphin check` 通过；账户 3296、`legacy_entries` 5448 行；余额合计 73980、流水 1207 笔（比 12 月 19 日的 73748、1115 笔多出的是之后正常业务产生的流水，对账通过）；`proxy.caddy` 含 `allow 10.87.11.68/32`；`dc`、`dcl` 在 443 与 18444 上均 200，公网 `https://dc.90016.top/` 返回 200；升级后 2 分钟内日志无错误。
- **待办**：Windows Chrome 或 Edge 上的印章显示由前端设计会话或用户核对；稳定后删除 `dolphin-cloud-old` 与 `prev-2ad11bd`。

## 2026-12-20 · 正式服务器清理

- **已删除**：旧容器 `dolphin-cloud-old`；镜像 `dolphin-cloud:local-amd64` 与回滚标签 `prev-bd5f2d9`、`prev-2069c50`、`prev-5537f75`、`prev-31a0bd8`；`/home/mdsy` 下的 `台账.xlsx`、`名单.xls` 与 `dolphincloud-temp/` 中的两份名册（含真实姓名）。
- **现状**：服务器上只有运行中的 `dolphin-cloud`（镜像 `main`，版本 `2ad11bd`）；磁盘已用 5.0G / 38G；容器保持 healthy。之后升级前先在服务器上给当前镜像打回滚标签。
- **保留**：升级前备份 `~/backup-pre-upgrade/dolphin-20261217-212245.tar.gz.age` 与容器内 `/data/backups` 的每日备份。

## 2026-12-19 · 正式服务器升级到 2ad11bd（旧台账明细界面）

- **本次运行**：镜像 `ghcr.io/hy916-cn/dolphin-cloud:main`，镜像 ID `sha256:15dc5f8e47b322b41cbd701dac730c4c761c02938f9ca9558002f1f00dcdd7a4`（amd64），版本 `2ad11bdd828008951f382665e8567d07ec5bbc43`。相对 31a0bd8 只改前端与设计系统，没有迁移：学生端与存折版的流水在期初旁显示“旧台账明细 N 笔”，后台学生详情仅银行管理员和行长可见。镜像经本机传到服务器；第一次传输被连接断开，重试后约 3 分钟完成。
- **升级**：替换前手动备份 `dolphin-20261219-174724.tar.gz.age`（先前另有 `dolphin-20261219-174352.tar.gz.age`），`dolphin check` 通过；沿用全部参数（含 `DOLPHIN_PROXY_PROTOCOL`）；约 15 秒变为 healthy。回滚标签 `dolphin-cloud:prev-31a0bd8`，旧容器 `dolphin-cloud-old`（已停止）。
- **核对**：`dolphin health`、`dolphin check` 通过；账户 3296、余额合计 73748、流水 1115 笔、`legacy_entries` 5448 行，与升级前相同；`proxy.caddy` 含 `allow 10.87.11.68/32`；`dc`、`dcl` 在 443 与 18444 上的 `/config.js` 与登录页均 200，公网 `https://dc.90016.top/` 返回 200；线上前端包含 `legacy_entries_of` 调用与“旧台账明细”文案；升级后 2 分钟内日志无错误。
- **待办**：稳定后删除 `dolphin-cloud-old`、镜像 `dolphin-cloud:local-amd64` 以及 `prev-bd5f2d9`、`prev-2069c50`、`prev-5537f75`、`prev-31a0bd8` 等回滚标签；服务器 `/home/mdsy` 下的台账、名单原始文件在用户确认后删除。

## 2026-12-18 · 正式服务器升级到 31a0bd8 并迁入旧台账明细

- **本次运行**：镜像 `ghcr.io/hy916-cn/dolphin-cloud:main`，镜像 ID `sha256:f44834934ffe11a55da0bd010e2f60e7652a382f7c3d8f14c55a3f6357b39ee8`（amd64），版本 `31a0bd82071532114f9a57da3cb7a9c952d3c51f`。本次带上迁移 `20261231000000_legacy_entries`（只读表 `legacy_entries`）与 `dolphin import-history [--check]`。镜像在本机拉取后 `docker save | gzip | ssh docker load` 传到服务器；这次链路只有约 160～220 KB/s，传输约 25 分钟（上一次约 3.5 分钟）。
- **升级**：替换前手动备份 `dolphin-20261218-221907.tar.gz.age`，`dolphin check` 通过，账户 3296、余额合计 73748；沿用全部参数（含 `DOLPHIN_PROXY_PROTOCOL`）；约 15 秒变为 healthy；`dolphin health`、`dolphin check` 通过，`proxy.caddy` 含 `allow 10.87.11.68/32`；`dc`、`dcl` 的 `/config.js` 与公网 `https://dc.90016.top/` 均 200。回滚标签 `dolphin-cloud:prev-5537f75`，旧容器 `dolphin-cloud-old`（已停止）。
- **历史明细迁入**：`import-history --check` 与正式导入结果相同：5448 行、1291 名学生、跳过 0。明细按台账原日期、金额、存/取、经办人、册号写入 `legacy_entries`，不写流水，不改余额、现金、利息、风险与信用分。
- **逐项比对**：CSV 5448 行与 `legacy_entries` 5448 行逐行一致（学号、存/取、日期、金额、经办人、册号，不符 0）；每位学生的存减取等于其期初（1291 人中 1291 人相符，其中 1115 人有期初、176 人净额为 0 且无期初），合计 73748；有期初但无明细的学生 0；导入后账户 3296、余额合计 73748、流水 1115 笔，均与导入前相同；`dolphin check` 通过；审计记录 `ledger.history` 1 条、`legacy_entries.insert` 5448 条。服务器上的 CSV 已删除。
- **说明**：学生与工作人员查看这些明细的界面随后续前端版本上线，目前只能在数据库中查到；经办人为空的 3635 行保持为空。
- **待办**：稳定后删除 `dolphin-cloud-old`、镜像 `dolphin-cloud:local-amd64` 与 `dolphin-cloud:prev-bd5f2d9`、`prev-2069c50`、`prev-5537f75` 等回滚标签；服务器 `/home/mdsy` 下的台账、名单原始文件在用户确认后删除。

## 2026-12-18 · 正式服务器升级到 5537f75 并迁入旧台账期初余额

- **本次运行**：镜像 `ghcr.io/hy916-cn/dolphin-cloud:main`，镜像 ID `sha256:22a9bde2d5433240b645d639ff361134b9276424ca6fd44c05385b24ba5cd7c4`（amd64），版本 `5537f75cd09417ef2c2b5b1f8cb2b1fd994aba18`。本次带上迁移 `20261230000200_ledger_openings` 与 `dolphin import-openings [--check]`。镜像在本机拉取后 `docker save | gzip | ssh docker load` 传到服务器（约 3.5 分钟）。
- **升级**：替换前手动备份 `dolphin-20261218-010329.tar.gz.age`，`dolphin check` 通过；沿用全部参数（含 `DOLPHIN_PROXY_PROTOCOL`）；约 15 秒变为 healthy；`dolphin health`、`dolphin check` 通过，账户 3296；`dc`、`dcl` 的 `/config.js` 与公网 `https://dc.90016.top/` 均 200。回滚标签 `dolphin-cloud:prev-2069c50`，旧容器 `dolphin-cloud-old`（已停止）。
- **自动毕业核对**：每日任务在 12 月 18 日 00:05 运行完毕；按 `past_division` 计算，在读学生中 2021 至 2026 届共 1605 人都没有超出小学 6 年级，应毕业 0 人，`student.graduate` 日志 0 条，二者一致。已毕业的 1691 人是名册导入时的状态。
- **台账迁入**：旧台账（2018 年 10 月至 2026 年 12 月）按姓名与存折号对应到学号，1 元按 1 HTB，定期存款按活期本金，名字相近的按最接近的系统姓名，数据有问题的行跳过。每人合成一笔 `opening` 流水，共 1115 人（在读 500 人，已毕业 615 人），合计 73748 HTB，`cash_delta` 为 0。
- **导入前后**：导入前备份 `dolphin-20261218-125648.tar.gz.age`，账户 3296、余额合计 0、无 `opening` 流水。`--check` 预检与正式导入的结果相同：写入 1115 笔、跳过 0 笔。导入后 `dolphin check` 通过，余额合计 73748，余额为正 1115 人、为负 0 人。
- **逐人比对**：CSV 中 1115 人的余额与期望金额逐一相符（相符 1115、不符 0），CSV 之外没有非零余额的账户；`opening` 流水 1115 笔、合计 73748、`cash_delta` 合计 0。服务器上的 CSV 已删除。
- **已确认的取舍**：台账中净额为 0 的 176 名学生、净额为负的 143 名学生没有迁入；总览看板的兑付能力因余额合计从 0 变为 73748 HTB 可能低于 30% 而标红，银行应有现金没变，不是风险提醒。
- **待办**：稳定后删除 `dolphin-cloud-old`、镜像 `dolphin-cloud:local-amd64` 与回滚标签；服务器 `/home/mdsy` 下的台账、名单原始文件在用户确认后删除。

## 2026-12-17 · 正式服务器升级到 2069c50（`main`）

- **本次运行**：镜像 `ghcr.io/hy916-cn/dolphin-cloud:main`，摘要 `sha256:6de1d1911b457923bcf1fb8532feb597ba3805d953811dcce33d87d4a129f445`（amd64），版本 `2069c50a761736ec2c6a959e4a87027d7db91b41`；`bca4b30` 只改文档，镜像相同。本次带上新迁移 `20261230000100_next_cohort`（开学前导入下一学年新生，只改 `import_roster` 的学届校验）。镜像在本机拉取后 `docker save | gzip | ssh docker load` 传到服务器（约 5 分钟）。
- **升级前**：`dolphin health`、`dolphin check` 通过；手动备份 `dolphin-20261217-230243.tar.gz.age`；1605 个账户、余额合计 0；旧镜像在服务器上打了回滚标签 `dolphin-cloud:prev-bd5f2d9`。
- **替换**：沿用全部参数，包括 `DOLPHIN_PROXY_PROTOCOL=10.87.11.68/32`、`BACKUP_RECIPIENT`、`--restart unless-stopped`、停止超时 120 秒、定制 Caddyfile（与镜像的差别仍只有 `dcl.90016.top` 一行）、端口与挂载。
- **核对**：约 10 秒变为 healthy；`dolphin health`、`dolphin check` 通过，迁移与镜像一致，升级时自动备份 `dolphin-20261217-230737.tar.gz.age`；账户 1605、余额合计 0、学生 1605，与升级前一致；`proxy.caddy` 已写入 `allow 10.87.11.68/32`；`dc.90016.top`、`dcl.90016.top` 在 443 与 18444 上 `/config.js`、登录页均 200，公网 `https://dc.90016.top/` 返回 200。
- **待办**：自动毕业尚未运行（`student.graduate` 日志 0 条），次日 02:00 每日任务后核对人数；稳定后删除 `dolphin-cloud-old`、镜像 `dolphin-cloud:local-amd64` 与回滚标签。

## 2026-12-17 · 正式服务器升级到 bd5f2d9（`main`）

- **本次运行**：线上镜像由本机构建的 `dolphin-cloud:local-amd64` 换成 `ghcr.io/hy916-cn/dolphin-cloud:main`，摘要 `sha256:5721f7cc9e81be6201ee258ba7db9f189a79b2a3267d211538dbab3e7d7dc03f`（amd64），版本 `bd5f2d97f934e10b1c7dd072e93dfa6ce03c2c8a`；`9f632da` 只改文档，镜像相同。包设为公开。服务器直接拉取 ghcr 只有约 15～100 KB/s，改为在本机拉取 amd64 镜像，`docker save | gzip | ssh docker load` 传到服务器（约 5 分钟）。
- **升级前**：旧镜像上 `dolphin health`、`dolphin check` 通过；手动备份 `dolphin-20261217-212245.tar.gz.age`，容器内与服务器 `~/backup-pre-upgrade/` 各一份；1605 个账户、余额合计 0、学生 1605 人。
- **替换**：`docker stop -t 120`，旧容器改名 `dolphin-cloud-old`（已停止，保留作回滚），新容器沿用 `DOLPHIN_DOMAIN=dc.90016.top`、`BACKUP_RECIPIENT`、`--restart unless-stopped`、停止超时 120 秒、数据卷 `dolphin-data`、PostgreSQL 数据卷、证书目录只读、`/etc/dolphin-cloud/Caddyfile`（与新镜像的 Caddyfile 只差 `dcl.90016.top` 一行）、端口 `127.0.0.1:18444`、`10.87.11.150:18444`、`10.87.11.150:443`。
- **核对**：约 15 秒变为 healthy；`dolphin health`、`dolphin check` 通过，迁移与镜像一致，升级时自动备份 `dolphin-20261217-214601.tar.gz.age`；账户 1605、余额合计 0、学生 1605，与升级前一致；`dc.90016.top`、`dcl.90016.top` 在 443 与 18444 上的 `/config.js` 和登录页均返回 200。
- **已确认的取舍**：新镜像首次每日任务会把超出年级的学生一次性改为毕业，写系统日志 `student.graduate`；升级时尚未运行（日志 0 条）。
- **访客真实 IP**：升级前业务日志里所有来源 IP 都是宿主机的 `10.87.11.68`（近 3 天 3227 条）。容器加 `DOLPHIN_PROXY_PROTOCOL=10.87.11.68/32`（重建约 30 秒，数据与账户数不变，`dolphin health`、`check` 通过），宿主机 Sakura FRP 隧道加 `proxy_protocol_version = v2`；用手机流量登录一次，Auth 日志 `remote_addr` 为访客公网 IP，访问正常。`login.ok` 仍没有 IP（Auth 钩子拿不到请求头，PHASE-1.md 已写明）。
- **待办**：确认次日 02:00 每日任务后毕业人数与预期相符；稳定后删除 `dolphin-cloud-old` 与镜像 `dolphin-cloud:local-amd64`。

## 2026-12-02 · 正式服务器升级到 89e0ab1

带上后台理财「更正」入口（`7499a0b`）、2026-12-01 审查的前端修复（`490680f`、`eb759b5`，新提示文案见 PHASE-1 §7.4、§7.6、§7.7 与 PHASE-2 §15、§16.4）、恢复测试的修正（`dc8b893`）和 `ws` 升级（`89e0ab1`）；CI 46862255677 全部通过并已发布。没有新迁移。12月2日（周三）18:46 开始。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 通过；迁移 113 个、账户 64 个、流水 128 笔、账号 88 个、考勤 20 条、理财 15 笔 |
| 备份 | `dolphin-20261202-184638.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-c23fcb6` |
| 升级 | `git -C src pull`（`c23fcb6` → `89e0ab1`）、`docker compose build`、`docker compose up -d`；容器用的是新镜像，healthy，迁移仍是 113 个；启动日志没有 `not properly shut down` |
| 升级后 | `dolphin check` 通过；`dolphin status` 写「migrations: as this image's」；上述数字与升级前相同；`/`、`/board`、`/login`、`/counter`、`/admin`、`/transfer` 返回 200 |

回滚：`docker tag dolphin-cloud:prod-c23fcb6 dolphin-cloud:local`，再 `docker compose up -d`；没有迁移，不需要恢复备份。

## 2026-12-02 · 正式服务器的恢复演练与定期周利率

### 恢复中途停容器

在正式服务器（`c23fcb6`）上演练 PHASE-1.md §9.2、§9.5 的「恢复中途被停」。12月2日（周三）13:16 开始，站点停了约 1 分钟。

| 步骤 | 结果 |
| --- | --- |
| 演练前 | 迁移 113 个、账户 64 个、流水 128 笔、账号 88 个、考勤 20 条、理财 15 笔、Storage 对象 4 个（磁盘上 4 个文件） |
| 备份 | `dolphin backup` → `dolphin-20261202-131641.tar.gz.age`（新镜像所做，带 `version`） |
| 恢复 | `docker exec -i dolphincloud dolphin restore dolphin-20261202-131641.tar.gz.age < backup-key.txt`：先备份当前数据（`dolphin-20261202-131701.tar.gz.age`），停掉服务，开始往 `dolphin_restore` 写入；`dolphin_restore` 出现的那一刻 `docker kill dolphincloud`（相当于断电） |
| 重新启动 | `docker compose up -d`；日志 `a restore was stopped midway; putting Storage's files right`；`dolphin_restore` 已删除，只剩 `postgres`；`/data/storage` 只有 `files`，没有恢复的工作目录；`/data/backups` 没有 `.part`；所有服务 RUNNING，healthy |
| 演练后 | 数字与演练前相同（日志只多了两条 `backup.create`），Storage 对象与文件仍是 4 个；`dolphin check` 通过；`dolphin status` 写「migrations: as this image's」；`/`、`/board`、`/login`、`/counter` 返回 200 |

被停的这一刻库还没有替换，所以库与图片都保持恢复前的样子，没有丢失业务。

### 定期周利率

11月30日银行管理员在参数页把定期周利率从 2.5、2.75、3、3.25、3.5（%/周）改成 0.56、1.13、2.25、4.5、9。按周计息，48 周存 100 HTB 到期会拿回 532 HTB。经产品方确认，12月2日以系统身份改回原值（`settings.term_rates`，日志 `settings.update`），银行管理员以后仍可在参数页修改。改动期间只有 11月26日开的 1 笔定期，用的是原来的 2.5%，不受影响。这次修改当时生成的风险提醒（`risk_alerts` 10）留给银行管理员标为已查看。

## 2026-12-02 · 正式服务器升级到 c23fcb6

带上 2026-12-01 审查的后端修复（账务与定时任务、文件传输与登录、备份与恢复，见上面三节）和后台理财「更正」（`7499a0b`）；CI 46681379207 通过。新增迁移 6 个（`20261228000000`～`20261229000100`）。步骤同 PHASE-1.md §9.5；12月2日（周三）12:43 开始。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 通过；账户 64 个、流水 102 笔、账号 88 个、考勤 20 条、理财 11 笔（持有中 4 笔）、迁移 107 个 |
| 备份 | `dolphin-20261202-124315.tar.gz.age`（加密，旧镜像所做，没有 `version` 文件）；旧镜像另存为 `dolphin-cloud:prod-7d6dbfa` |
| 升级 | `git -C src pull`（`7d6dbfa` → `c23fcb6`）、`docker compose build`（按钉住的 digest 拉取基础镜像）、`docker compose up -d`；容器用的是新镜像，healthy，迁移从 107 个到 113 个；启动日志没有 `not properly shut down` |
| 升级后 | `dolphin check` 通过；`dolphin status` 写「migrations: as this image's」；上述数字与升级前相同；`/`、`/board`、`/login`、`/counter`、`/admin` 返回 200 |

回滚：`docker tag dolphin-cloud:prod-7d6dbfa dolphin-cloud:local`，再用旧镜像里的 `dolphin` 恢复上面的备份（新镜像会拒绝恢复旧版本的备份，见 PHASE-1.md §9.5「恢复其他版本的备份」）。

上线前仍需完成：客户端的新提示文案（登录锁定按网络、空间已满不提示重传、现金付出与理财买入的上限）和审查前端 #14～#18 由前端完成后再升级。

## 2026-12-01 · 备份、恢复与发布的加固（审查 2026-12-01 #3～#10、#23）

修复 [2026-12-01 审查](../audit/audit-2026-12-01.md) 的 Should #3～#10 与 Nice #23：恢复中途被打断后的收尾、备份失败的清理、备份与恢复互斥、秘密文件原子写入、启动时补做备份、`jobs fetch` 读不出品种时报错、CI 发布测过的同一个镜像并钉住基础镜像，以及恢复其他版本的备份时的检测。没有新迁移。

### 本次运行

| 检查 | 结果 |
| --- | --- |
| `db-test.sh dolphin-cloud:be46` | 61 个文件全部通过 |
| `smoke-test.sh dolphin-cloud:be46` | 通过，含新增的「`jobs fetch` 读不出品种时失败并写日志」 |
| `restore-test.sh dolphin-cloud:be46` | 13 项通过（新增：秘密文件缺键、启动补做备份、备份中途失败、读不出的 `db.dump`、恢复与备份并发、恢复中途停容器、其他版本的备份）；`pg_restore` 失败的一项改用替身 `pg_restore` |
| `upgrade-test.sh 85d540a`、`rollback-test.sh 85d540a` | 通过；升级测试改为从日志确认升级前的备份来自 `dolphin-migrate` |
| `E2E_SHARDS=3 e2e-test.sh dolphin-cloud:be46` | 250 条全部通过（83 + 80 + 87） |

CI 46629780621 的恢复测试曾失败：`backup-schedule` 启动时的备份与紧接着的一次备份落在同一秒，同名覆盖；`39928b2` 改为同名时等到下一秒，并在 `restore-test.sh` 加了这一项。

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| #3 恢复中途被打断 | 换图片前写的 `phase` 文件即标记；入口脚本发现 `/data/storage/.restore.*` 时先只启动 Postgres，执行 `dolphin recover`：库还没替换就把图片放回原处，删除 `dolphin_restore`、`dolphin_old`，再照常启动。`dolphin restore` 遇到上次留下的工作目录时先停下服务再放回图片 | `restore-test.sh` 第 5、6 步 |
| #4 备份失败的清理 | `backup` 用 `trap` 删除这次的临时目录和 `.part`，开始前删除之前被杀的备份留下的 `.part`；空归档算失败；同一秒里已有同名备份时等到下一秒再取名，不覆盖；`dolphin status` 只认完整、非空的归档，没有时写 `none` | 第 1b 步：替身 `age` 写出一半后失败，不留 `.part` 与 `/tmp` 目录，`status` 仍是上一个备份 |
| #5 备份与恢复互斥 | `restore` 取 `/data/run/restore.lock`（另一个恢复直接拒绝）和 `/data/run/data.lock`（等正在进行的备份最多 10 分钟）；`backup` 取 `data.lock`，最多等 1 小时；恢复自己的安全备份在锁内进行 | 第 4 步：恢复停在 `pg_restore` 时，第二个恢复被拒绝，备份一直等待、不写任何文件 |
| #6 秘密文件 | 先算出四个键，写 `env.tmp`（`umask 077`）再 `mv`；每次启动检查四个键都不为空，缺哪个报哪个并退出 | 第 0 步：只有 `POSTGRES_PASSWORD` 的 `env` 让容器报 `has no JWT_SECRET` 并退出；正常启动后 `env` 为 600、不留 `env.tmp` |
| #7 补做备份 | `dolphin-backup-schedule` 启动后等迁移完成（新命令 `dolphin ready`），一天内没有完整备份就立即备份一次 | 新卷启动即有一个备份；把备份改成两天前再重启调度，补做一个；一天内有备份时不补做 |
| #8 `jobs fetch` | 品种列表单独查询，psql 失败或列表为空时报错、写 `wealth.fetch_failed`（`symbol` 为空），退出码 1 | `smoke-test.sh`：`products` 为 `1` 和 `[]` 时都失败并写日志 |
| #9 CI 与基础镜像 | 新的 `build` 任务只构建一次，`docker save` 为工作流产物并记下 sha256；`image`、`e2e` 以及每周的 `perf`、`upgrade`、`rollback` 都校验后载入它；`image` 推送 `ci-<sha>` 时记下 digest，`publish` 按这个 digest 打 `main`、`sha-<sha>`。Dockerfile 的六个基础镜像钉成「标签@sha256」，更新办法写在 Dockerfile 开头与 PHASE-1.md §9.1 | CI 46681379207（`39928b2`）全部通过：`image` 推送 `ci-39928b2` 得到 `sha256:d12879cc…`，`publish` 由这个 digest 建出 `main`、`sha-39928b2`（索引 `sha256:aa7b7eb7…`，其中唯一的清单就是 `d12879cc…`） |
| #10 其他版本的备份 | 解包后用 `pg_restore --data-only` 读出备份的 `app_migrations`，与镜像的迁移文件比对，不同就在备份和停服务之前拒绝：较早的版本提示用那个版本的镜像恢复再启动本镜像（与升级相同），较新的提示用那个版本的镜像；备份新带 `version` 文件，消息里写出备份时的镜像版本。不在恢复里自动迁移，回滚流程不受影响。`dolphin health` 在 `dolphin-migrate` 结束后核对迁移记录与迁移文件，`dolphin status` 新增 `migrations` 一行 | 第 7 步：镜像多一个迁移、库多一个迁移两种情况都拒绝且不变，`health` 失败并写出 `missing`/`unknown`；回滚测试照常通过 |
| #23 文档 | PHASE-1.md §9.5 新增「恢复其他版本的备份」；§9.2～§9.4、§10 与 README 同步 | 本提交 |

### 已确认的取舍

- 恢复其他版本的备份一律拒绝，不提供「恢复后自动迁移」的选项：较早版本的备份按回滚的办法在旧镜像里恢复，再启动新镜像迁移，走的都是已有测试覆盖的路径。
- `backup` 等恢复最多 1 小时、`restore` 等备份最多 10 分钟；第二个恢复不排队，直接拒绝。
- apt 安装的包随 Postgres 基础镜像的 Debian 源，不单独钉版本；基础镜像的 digest 需要人工定期更新（建议每月一次）。
- CI 的端到端测试要等镜像构建完再开始，总时长比各自构建时多几分钟。
- `e2e-test.sh` 起容器前放一个当天的占位备份，调度器启动时不补做备份，避免 `backup.create` 在快照之后写进日志。

### 正式服务器升级时注意

- 不需要手动操作。新镜像第一次启动时自动建立 `/data/run/data.lock`、`/data/run/restore.lock`；之后的备份多一个 `version` 文件，旧镜像的 `restore` 照常能恢复。
- 正式服务器用 `docker compose build` 从源码构建，第一次构建会按钉住的 digest 拉取基础镜像。
- 只要求 `/data/secrets/env` 四个键齐全；正式服务器的文件是首次启动时完整写入的，不受影响。
- 升级后 `dolphin status` 多一行 `migrations: as this image's`；`dolphin health` 在迁移不一致时会失败，升级、回滚的步骤不变。

### 上线前仍需完成的事项

- 在正式服务器上做一次「恢复中途停容器 → 重新启动」的演练，确认日志出现 `a restore was stopped midway`、图片与库一致。
- 考虑用 Dependabot 等工具提醒更新 Dockerfile 里的 digest（需要新增 `.github/dependabot.yml`）。

## 2026-12-01 · 审查修复：账务与定时任务

修复 `docs/audit/audit-2026-12-01.md` 的 Must #1、#2，Should #11、#12、#13、#19，Nice #22。迁移 `20261228000000_wealth_jobs.sql`、`20261228000100_wealth_correct_closed_day.sql`、`20261228000200_cash_payout_limit.sql`、`20261228000300_wealth_reversal_bigint.sql`，pgTAP `63_ledger_audit_fixes.sql`、`64_wealth_lock_order.sql`、`67_wealth_reversal_bigint.sql`。

| 问题 | 修法 | 证据 |
| --- | --- | --- |
| Must #1 补登按休市计入的工作日后次日重复计入 | `correct_wealth_day` 对没有前一收盘价的日子取之前最近的收盘价作前一收盘价，记下这一天的收盘价；这一天有收盘价时下一个交易日按它重算涨跌 | 63：恒生指数漏了 3月4日，补涨跌或补收盘价后净值与一开始就取到正确行情完全相同 |
| Must #2 找零金额无上限拖垮数据库 | `pay_out` 一笔付出最多 100,000 HTB，超过时在配钞前返回 `INVALID_AMOUNT`（`{"amount","max"}`）；兑换、取款、现金放款都经过它 | 63：找零 999,999 HTB 与直接付出 1,000,000 HTB 都在 1 秒内被拒；100,000 HTB 照常 |
| Should #11 一次补多天只在最后平仓 | `advance_wealth_navs` 按天推进：每天计入各品种净值后估值、平仓 | 63：一次取到 3 天、中途触 0 又反弹的 10 倍持仓在第一天结束时平仓 |
| Should #12 现值与利息转 integer 溢出 | `value_centi`、`interest_centi` 改 `bigint`，估值、卖出的盈亏、`check_balances` 的合计、冲正卖出时的零头用 `bigint`；单笔买入最多 1,000,000 HTB | 63：1,000,000 HTB 10 倍、净值 3.1 时现值 22,000,000 HTB 照常估值、卖出，对账无差异；67：这笔卖出由银行管理员冲正，理财恢复为原现值，对账无差异 |
| Should #13 估值与柜台卖出锁序相反 | 估值前按学号锁住所有持有中理财的账户（`app_private.lock_wealth_accounts`），更正行情同样 | 64：柜台锁住账户后估值开始，柜台再锁理财，没有死锁，估值随后平仓；旧代码上同一用例死锁 |
| Should #19 测试缺口 | 以上各条都有用例；07、28 随返回类型改为 `bigint` | 63、64 在 7d6dbfa 的镜像上失败，在本次镜像上通过 |
| Nice #22 幂等分支不核对学号 | `buy_wealth` 的 `p_id` 已是另一位学生的理财时返回 `INVALID_INPUT`（`field: id`） | 63 |

本次运行：镜像构建、`db-test.sh` 全部通过，`smoke-test.sh`、`E2E_SHARDS=3 e2e-test.sh`、`upgrade-test.sh 85d540a`、`rollback-test.sh 85d540a` 通过。

规则决定：
- 一笔现金付出超过 100,000 HTB 不办理，不拆成大面额（与 `cash_plan` 的上限一致）；取款单笔限额可设到 1,000,000 HTB，超过 100,000 HTB 的要分笔。
- 理财单笔买入 1～1,000,000 HTB：本金 × 倍数、平仓净值等仍按 integer 计算，这个上限保证它们不越界；现值与利息本身随净值增长，改为 `bigint`。

客户端要跟着改：`INVALID_AMOUNT` 带 `max` 时写明上限（兑换：「找零最多 100,000 HTB，请核对收到的现金」；取款、放款：「一次最多付出 100,000 HTB 现金，请分笔办理」；理财买入：「单笔理财最多买入 1,000,000 HTB」）；理财买入金额输入框上限 1,000,000。

同类路径：平仓与到期转回的理财不能冲正；注销经 `end_wealth` 卖出，盈亏已是 `bigint`；`wealth_close` 的金额与活期余额是 integer（HTB），上限约 21 亿 HTB，远高于上述规模。
## 2026-12-01 · 文件传输空间与登录锁定（审查 2026-12-01 #20、#21）

迁移 `20261229000000_transfer_space.sql`、`20261229000100_login_source_lock.sql`，测试 `65_transfer_space_login_source.sql`。

### 完成的事项

| 条目 | 修法 | 证据 |
| --- | --- | --- |
| #20 只声明大文件就能占满 5 GB | 全站 5 GB 只计未到期的取件（合计大小）和 2 小时内未完成的发送已传上的文件（Storage 的实际大小，`app_private.transfer_space()`）；`finish_transfer` 生成取件码前再核一次“未到期的取件 + 这次”，超过时 `STORAGE_FULL`、文件保留到 2 小时期满 | 65：3 个 IP 声明 6 GB 后别人照常发送；已传的按实际大小计、过 2 小时不计；两个并发发送只有先完成的拿到码，腾出空间后后者再完成；39、57 按新规则更新 |
| #21 知道登录名就能一直锁住账号 | 登录锁定按“账号 + 来源 IP”计数和锁定：IP 取自 Auth 钩子事件的 `metadata.ip_address`（Caddy 设置的 `X-Forwarded-For`）；同一 IP 15 分钟内输错 5 次只锁该 IP，其他 IP 输对照常登录；输对只清本 IP 的计数；`reset_password` 等清所有 IP；`login.failed` / `login.locked` 记下 `ip`。`bind_salary_account` 的学生密码按调用者 IP 同样计数 | 65：一 IP 锁定后另一 IP 照常登录、各 IP 分别计数、重置清除全部、日志带 IP、绑定工资账户按 IP 锁定；09、11、06 不变通过；冒烟测试经 HTTPS 验证锁定 |

### 已确认的取舍

- 共用出口 IP（经公网域名从校内访问）时，同一出口下的人仍可能把某个账号在该出口锁 15 分钟；本人换一个网络（如手机流量、校内内网地址）即可登录。不按账号整体锁定，是为了不让任何人把本人挡在门外。
- 防猜测按每个 IP 每个账号每小时约 20 次；来自很多 IP 的猜测不再被账号整体锁定挡住，靠 8 位密码与 Auth 的按 IP 限流。
- 只声明不上传不占空间，所以多个发送可以同时声明超过剩余空间；先完成的拿到取件码，后完成的在 `finish_transfer` 得到 `STORAGE_FULL`。

### 前端要跟着改的

- 文件传输页：`finish_transfer` 也可能返回 `STORAGE_FULL`（文件已传完），提示同「存储空间已满」「存储空间已满，请过几天再试。」，不要当作“没有传完”让用户重传。
- 登录页：`LOGIN_LOCKED` 的说明改为只针对当前网络，建议「密码输错次数过多」「这个网络已暂停登录这个账号 15 分钟。请稍后再试，或换一个网络登录。」；工资账户绑定的 `LOGIN_LOCKED` 同理。


## 2026-12-01 · 正式服务器升级到 7d6dbfa

带上看板的两处调整：活期一行海豚蓝底、白字（设计系统 v32，`8477e93`），理财每行都写行情日期（`3fff688`，CI 46617031293 通过）；没有新迁移。步骤同 PHASE-1.md §9.5；12月1日（周二）17:41 开始。

| 步骤 | 结果 |
| --- | --- |
| 备份 | `dolphin-20261201-174134.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-decbfd6` |
| 升级 | `git -C src pull`（`decbfd6` → `7d6dbfa`）、`docker compose build`、`docker compose up -d`；容器用的是新镜像，healthy，迁移仍是 107 个；启动日志没有 `not properly shut down` |
| 升级后 | `dolphin check` 通过；账户 64 个、流水 100 笔、账号 88 个、考勤 19 条、理财 10 笔（比上次升级多的是这半小时里柜台办的业务）；`/`、`/board`、`/login` 返回 200 |

回滚：`docker tag dolphin-cloud:prod-decbfd6 dolphin-cloud:local`，再 `docker compose up -d`；没有迁移，不需要恢复备份。

## 2026-12-01 · 正式服务器升级到 decbfd6

带上一页三栏的利率看板（`afb10b6`）和 PHASE-2 的看板说明（`decbfd6`），没有新迁移。步骤同 PHASE-1.md §9.5；12月1日（周二）17:11 开始。

| 步骤 | 结果 |
| --- | --- |
| 备份 | `dolphin-20261201-171135.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-85d540a` |
| 升级 | `git -C src pull`（`85d540a` → `decbfd6`）、`docker compose build`、`docker compose up -d`；容器用的是新镜像，healthy，迁移仍是 107 个；启动日志没有 `not properly shut down` |
| 升级后 | `dolphin check` 通过；账户 64 个、流水 96 笔、账号 88 个、考勤 18 条、理财 9 笔，与升级前相同；`/`、`/board`、`/login` 返回 200 |

回滚：`docker tag dolphin-cloud:prod-85d540a dolphin-cloud:local`，再 `docker compose up -d`；没有迁移，不需要恢复备份。

## 2026-12-01 · 正式服务器升级到 85d540a 并更正纳斯达克行情

带上理财取数校验与行情更正（M30，迁移 `20261227000000`）。步骤同 PHASE-1.md §9.5；12月1日（周二）13:26 开始。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 通过；账户 64 个、流水 96 笔、账号 88 个、考勤 18 条、理财 9 笔、迁移 106 个；`ndx` 持有中 1 笔（1 倍，11月30日买入，买入净值 1.011270 为 11月29日的），没有按 11月30日及以后的净值成交的 |
| 备份 | `dolphin-20261201-132646.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-f5a9790` |
| 升级 | `git -C src pull`（`f5a9790` → `85d540a`）、`docker compose build`、`docker compose up -d`；容器 healthy，迁移从 106 个到 107 个；启动日志没有 `not properly shut down` |
| 升级后 | `dolphin check` 通过；上述数字与升级前相同；`/`、`/board`、`/counter`、`/admin` 返回 200 |
| 更正行情 | 腾讯在美股收盘后不久返回的 `us.NDX` 最新一根 K 线是另一只股票（DX）的价格，11月27日、30日记成了 10.20、10.01。用 `app_private.correct_wealth_day(…, app_private.system_user())` 在一个事务里改为 26726.39、27065.43（纳斯达克官网收盘价）：11月27日是净值起点，净值不变；11月30日涨跌 1.2686%，本周锚点 2.39%，收益率 3.1529%，净值从 0.809016 改为 1.043154；那笔持仓的现值从 14385.60 HTB 改为 18548.95 HTB；`check_balances` 没有差异，`dolphin check` 通过 |

回滚：`docker tag dolphin-cloud:prod-f5a9790 dolphin-cloud:local`，再按 §9.5 用新镜像里的 `dolphin` 恢复上面的备份（会撤销这次更正）。

## 2026-12-01 · 理财行情更正

腾讯在美股收盘后不久返回的 `us.NDX` 最新一根日线曾是另一只股票的价格（约 10 美元），正式库因此记进纳斯达克 100 的 11月27日（10.20）和 11月30日（10.01），11月30日按 −20% 计入。取数从此拒绝这种来源，银行管理员可以更正已计入的行情。

### 本次运行

| 检查 | 结果 |
| --- | --- |
| `db-test.sh dolphin-cloud:be44` | 60 个文件全部通过；`62_wealth_correct.sql` 52 项 |
| `smoke-test.sh dolphin-cloud:be44` | 通过 |
| `E2E_SHARDS=3 e2e-test.sh dolphin-cloud:be44` | 247 条通过；`reports.spec.ts` 的「本月」图表在每月 1 日只有 1 天、不画图而失败，与本次改动无关，交前端处理 |
| `upgrade-test.sh f5a9790`、`rollback-test.sh f5a9790` | 通过 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| 取数校验 | 要新写入的一天与前一个交易日相比涨跌超过 ±50% 时整个来源不写，改取下一个来源；±50% 以内照常 | 迁移 `20261227000000_wealth_correct.sql`；`62_wealth_correct.sql` |
| 更正行情 | `correct_wealth_day`（银行管理员）与内部函数 `app_private.correct_wealth_day`：更正收盘价或涨跌，下一天的涨跌、之后的净值、持有中的现值随之重算，与当初就取对相同；用过会变的净值买入、卖出或平仓时 `WEALTH_DAY_USED`；日志 `wealth.correct` | 同上；复现正式库的两天，更正后 11月30日净值 1.042610 |

### 上线前仍需完成的事项

- 后台「理财」页的更正入口与 `WEALTH_DAY_USED` 的文案（PHASE-2 §16、错误码表）。
- 正式服务器升级后，以系统身份更正纳斯达克 100 的 11月27日和 11月30日。

## 2026-11-30 · 正式服务器升级到 f5a9790

带上 11-28 以后的功能：文件传输的文字、不写原因切换信用分、利率看板轮播、理财杠杆与亏完平仓、柜台配钞与补拿备用金、贷款期限 2 / 4 / 12 / 24 / 48 周与还款方案、考勤里以前的下班总结、二次确认与打印排版，以及对应的手机适配。8 个迁移（`20261221000000`～`20261226000000`）。步骤同 PHASE-1.md §9.5；11月30日（周一）18:02 开始。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 通过；账户 64 个、流水 88 笔、账号 88 个、考勤 17 条、理财 7 笔、迁移 98 个 |
| 备份 | `dolphin-20261130-180219.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-7f3b6db` |
| 升级 | `git -C src pull`（`7f3b6db` → `f5a9790`）、`docker compose build`、`docker compose up -d`；容器 healthy，迁移从 98 个到 106 个，与仓库一致；启动日志没有 `not properly shut down` |
| 升级后 | `dolphin check` 通过；上述数字与升级前相同；`add_float`、`cash_plan`、`duty_history`、`create_transfer`、`buy_wealth` 已存在；`https://dc.90016.top` 的 `/`、`/login`、`/counter`、`/admin`、`/board`、`/transfer` 返回 200 |

回滚：`docker tag dolphin-cloud:prod-7f3b6db dolphin-cloud:local`，再按 §9.5 用新镜像里的 `dolphin` 恢复上面的备份。

## 2026-11-30 · 二期 M27～M29 收尾

11月28日正式服务器升级到 `7f3b6db` 之后的一批：文件传输带文字（M27）、理财杠杆（M28）、柜台期限、配钞与以前的总结（M29），以及信用分开关、利率看板、日志汉化、存折版切换和手机适配。已随 `f5a9790` 上线（上一节）。

### 本次运行

| 检查 | 结果 |
| --- | --- |
| 后端各子会话（镜像 `be38`～`be43`） | `db-test.sh`、`smoke-test.sh`、`E2E_SHARDS=3 e2e-test.sh` 通过；有迁移的另跑 `upgrade-test.sh 7f3b6db`、`rollback-test.sh 7f3b6db` 通过 |
| CI 46288779216（`0d88b75`） | 全部通过：理财杠杆与亏完平仓后不能冲正 |
| CI 46362886003（`0af66a6`） | 全部通过：M29 客户端；`cash.test.mjs` 与后端的 14 行配钞用例、7 行柜台用例逐行一致 |
| CI 46394326767（`f5a9790`） | check、image、端到端 4 份全部通过，镜像已发布 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| M27 文件传输带文字 | 一次发送可带至多 10,000 字，也可只发文字；后台只看字数 | 迁移 `20261221000000`；`57_transfer_text.sql`；后端 `179cb70`、文档 `2d03889`；前端 `a5a118b`、`73f88ae` |
| 信用分开关不写原因 | 暂停、开启信用分都不用写原因 | 迁移 `20261222000000`；`58_credit_switch_no_reason.sql`；后端 `abe9d08` |
| 利率看板 | 三页轮播；信用分暂停时写明均按 600 分计；活期计息关闭时不显示 0% | 文档 `b47418b`；设计系统 `a2902e4`；前端 `6183b29` |
| 日志汉化 | 后台日志的每个操作和字段都显示中文，`audit-names.spec` 检查不漏 | 设计系统 `49aa3a3`；前端 `ed3b4c9`；文档 `341bbf0` |
| 输入框不自动填充 | 轧账、备用金、提取文件等处不再带出浏览器记住的旧值 | 前端 `3320c4f` |
| 存折版切换 | 已登录时从切换账号打开存折版进入存折登录；「我的」页的切换动画 | 设计系统 `3047167`；前端 `bb593d2`、`1a70d3d` |
| M28 理财杠杆 | 1～10 倍，借来的部分按买入时的周贷款利率计息，现值最低 0，亏到 0 自动平仓，已平仓的不能冲正 | 迁移 `20261224000000`、`20261226000000`；`60_wealth_leverage.sql`、`61_liquidated_reversal.sql`；后端 `706bffa`、`2d01f73`、`0d88b75`；设计系统 `8707aaa`；前端 `4380e47`、`22d5d5c` |
| M29 柜台 | 服务器从储蓄盒配钞（张数最少），凑不出时提示补拿多少备用金；上班中补拿备用金；贷款期限 2 / 4 / 12 / 24 / 48 周并显示还款方案；考勤里看、重印以前的下班总结；所有操作二次确认，上班中退出先提醒下班；打印排版与实点自动填写 | 迁移 `20261225000000`～`20261225000300`；`59_counter_float_history.sql`；后端 `aa4aa91`、`6a7133c`、`ba18f6d`；设计系统 `fc45dbd`、`1b97c62`、`5268d20`；前端 `49f651e`、`0af66a6`；文档 `fa0daac`、`daa426b` |
| 手机适配 | 还款方案、期数和上下班记录在手机上排得下 | 设计系统 `bc82fbf`、`d2de2a3`；前端 `f5a9790` |

### 已确认的取舍

| 事项 | 规则 |
| --- | --- |
| 杠杆借款的额度 | 借来的部分不受单笔贷款额度限制，只要求没有未结清的贷款、信用分可以贷款 |
| 亏完平仓 | 学生最多亏掉本金（利息也从本金里扣）；净值一天跌过平仓点时，超出本金的部分由银行承担，不记到学生名下 |
| 补拿备用金 | 不发风险提醒，每笔有记录和日志，轧账时核对 |
| 以前的贷款期限 | 迁移前开的 1～8 期贷款照常有效，新贷款只能选五种期限 |
| 配钞预览 | 柜台按本地算法预览，办理以服务器配出的面额为准 |

### 上线前仍需完成

- 向柜员说明新办法：配钞按储蓄盒、凑不出时先补拿备用金再办理；贷款只有五种期限；理财可选倍数，亏到 0 自动平仓。
- 现场确认：手机和 iPad 上柜台的二次确认、打印弹窗和还款方案显示完整；利率看板三页在大屏上 3 米外可读。

## 2026-11-28 · 正式服务器升级到 7f3b6db

带上 11-26 审查的全部修复（下一节）：恢复脚本、7 个迁移（`20261220000000`～`20261220000600`）和对应的前端。步骤同 PHASE-1.md §9.5；11月28日（周六）17:19 开始，不营业。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin health`、`dolphin check` 通过；账户 64 个、余额合计 1949 HTB、流水 61 笔、账号 88 个、库存 91 件、考勤 13 条、迁移 91 个；持有中的理财 0 笔，未到期的定期 1 笔 |
| 备份 | `dolphin-20261128-171939.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-85d3847` |
| 升级 | `git -C src pull`（`85d3847` → `7f3b6db`）、`docker compose build`、`docker compose up -d`；约 6 秒内 `dolphin health` 通过，迁移从 91 个到 98 个，与仓库一致；启动日志没有 `not properly shut down` |
| 升级后 | `dolphin check` 通过；上述数字与升级前相同；`app_private.txn_at`、`app_private.wealth_settled` 已存在；`https://dc.90016.top` 的 `/`、`/board`、`/clock`、`/transfer` 返回 200，`public_rates` 正常返回 |

回滚：`docker tag dolphin-cloud:prod-85d3847 dolphin-cloud:local`，再按 §9.5 用新镜像里的 `dolphin` 恢复上面的备份。

## 2026-11-28 · 11-26 审查的处理

处理 [11-26 全量审查](../audit/audit-2026-11-26.md)（基线 `9654729`）的全部 20 条：后端与文档的第 3、4、6、7、8、14、15、16、17、20 条（`80c3ede`），恢复脚本的第 1、2、5 条（`80bdb48`），前端的第 8～13、18、19 条（设计系统 `bf5f712`、`ddce003`、`be97539`，client `f2eabc8`）。每条先在最新的 `origin/main`（`37041c2`）上确认问题仍在，都仍成立（第 20 条：已有「学生只读到本人流水」的断言，缺他人账户、考勤和 anon 读取的断言）。下面的本次运行和逐条结果是后端部分；恢复脚本和前端见「恢复脚本与前端」。

### 本次运行

镜像 `dolphin-cloud:be37`。以下各脚本同时开始、各用自己的容器。

| 检查 | 结果 | 用时 |
| --- | --- | --- |
| `db-test.sh` | 通过，54 个 pgTAP 文件共 3545 项，含新增的 `50`～`56` 共 69 项 | 约 3 分钟 |
| `smoke-test.sh` | 通过，21 项 | — |
| `E2E_SHARDS=3 e2e-test.sh` | 通过，219 条（69 + 73 + 77），没有跳过的用例 | 6 分 15 秒 |
| `sim-test.sh` | 通过；六个品种各 134 个净值，最慢的 `run_daily` 237 毫秒、`run_weekly` 8.8 秒，一学期 176 秒 | — |
| `upgrade-test.sh 85d3847` | 通过：迁移 91 → 98 个，升级前自动备份，余额与库存不变，`dolphin check` 一致，种子账号能登录 | 32 秒 |
| `rollback-test.sh 85d3847` | 通过：升级后办理业务，回滚后结构与备份一致、余额与库存同备份，柜台照常办理 | 50 秒 |

### 完成的事项

| 条目 | 处理 | 证据 |
| --- | --- | --- |
| 6 补登行情 | 某个工作日已按休市计入净值后，`record_wealth_day` 返回 `WEALTH_DAY_SETTLED`（`{"product","day","nav_day"}`），取数也跳过它；`wealth_overview().products[].inferred` 列出最近 30 天净值里按休市计入的工作日。规则见 PHASE-2 §10.10 | 迁移 `20261220000000`；`50_wealth_late_day.sql`；`47_wealth_products.sql` 随新字段调整 |
| 7 商品价格 | 价格 1～1,000,000 HTB，超出 `INVALID_INPUT`（`{"field":"price","min":1,"max":1000000}`）；柜台兑换和补录的合计按 `bigint` 累加，超大订单返回 `INSUFFICIENT_BALANCE` 或 `CASH_NOT_ENOUGH` | 迁移 `20261220000100`；`51_product_price_limit.sql`（9999 件 × 1,000,000 HTB） |
| 8 更正现金兑换 | 原流水没有增加活期（含现金兑换）或改了学生时先冲正再记新流水，库存先还回；库存为 0 时只改说明、只改学生的更正能保存 | 迁移 `20261220000200`；`52_correct_reverse_first.sql`（换回旧函数时失败） |
| 14 信用分 | `repay_on_time` 只给已开始的期（应还日前 7 天起）且不在放款当天；8 期同日借还不加分，规则见 PHASE-2 §8.2 | 迁移 `20261220000300`；`53_loan_on_time_credit.sql`；`26_loans.sql` 中放款当天还款的一项改为不加分 |
| 15 补签 | `makeup_attendance` 对未开启参与考勤的人返回 `ATTENDANCE_OFF` | 迁移 `20261220000400`；`54_makeup_attendance_off.sql` |
| 16 注销竞态 | `close_accounts` 先锁账户、锁后再核对学生状态，再查贷款、理财、定期；`lock_account` 锁住账户后再核对一次状态，注销之后才拿到锁的柜台业务返回 `STUDENT_INACTIVE` | 迁移 `20261220000500`；`55_close_accounts_lock.sql`（两个会话：先买入后注销时理财被一并卖出，先注销后存款时存款被拒；换回旧函数时两种都失败） |
| 17 离线存款记日 | 报表、经营看板、货币监控按 `app_private.txn_at` 统计：离线存款的本机时间不晚于上传、不早于上传前 7 天时按本机时间，否则按上传时间；轧账、下班总结和流水列表仍按上传时间。规则见 PHASE-2 §7.4 | 迁移 `20261220000600`；`56_offline_business_day.sql` |
| 20 横向读取 | 学生按学号读他人的流水、账户、学生、考勤、信用分都是 0 行；anon 对 `public` 的每个表、视图都没有读权限，读时报权限错误；写入由 `20_rpc_matrix.sql` 覆盖 | `05_rls.sql` |
| 3、4 文档 | 写入 PHASE-2 §16.4、§10.10 | 见下 |

### 已确认的取舍

| 事项 | 规则 |
| --- | --- |
| 第 4 条 理财成交价 | 买卖按最近已计入的净值成交，收盘后到净值写入前、以及盘中，成交价与当天的实际涨跌有价差；不改为按下一个净值成交，也不在写入前停止交易，异常买卖由风险提醒「频繁操作」发现（PHASE-2 §10.10） |
| 第 3 条 取件码 | 取件码 4 位、只按来源 IP 限速，是已接受的风险；文件传输不用于发送含个人信息的文件（PHASE-2 §16.4） |
| 补签与考勤开关 | 补签也必须先开启参与考勤，与签到、上班一致 |
| 补登与更正行情 | 按休市计入的工作日不再补登，由银行管理员用 `correct_wealth_day` 更正；已计入的行情错了也同样更正，之后的净值和持有中的现值随之重算。更正会改变已被买入、卖出或平仓用过的净值时拒绝（`WEALTH_DAY_USED`），这些学生用调账处理（PHASE-2 §10.10） |
| 离线存款记日 | 报表按柜台实际收款时间；轧账按上传的那次上班，因为现金在那次上班清点 |

### 恢复脚本与前端

| 条目 | 处理 | 证据 |
| --- | --- | --- |
| 1、2、5 恢复 | `dolphin restore` 先检查备份包、另起进程做安全备份，失败即停止且不改动；备份恢复进新库，在一个事务里两次改名替换 `postgres`；Storage 文件用改名换入，数据库没换成时放回；停服务前设好 trap，无论怎样结束都重新启动全部服务；中途被杀时下次恢复先收拾残留 | `80bdb48`；新增 `docker/restore-test.sh`（6 项），已加入 CI |
| 8 更正现金兑换（前端） | 可兑数量为现有库存 + 原流水的件数，与后端先冲正一致 | `f2eabc8`；`manual.spec`：库存为 0 时更正现金兑换并换学生，能保存，库存仍为 0 |
| 9 还款预览 | 按 `loan_take` 的条件判断：多于剩余本金、又不够还清（利息有零头）时字段报错并禁用确认 | `f2eabc8`；`loan.spec` |
| 10 文件传输 | 2 小时内重试沿用原上传地址；失败时也调用 `finish_transfer` 按 `missing` 标出；移除失败的文件后重开一批；过期按「这次发送已失效」处理（PHASE-2 §16） | `f2eabc8` |
| 11 离线队列 | 网络错误、超时、没有状态码和 5xx 留在队列里按 5 秒、15 秒、1 分钟、5 分钟退避重试，保持顺序；只有业务拒绝算未能入账 | `f2eabc8` |
| 12 理财持仓 | 每次 50 笔分页，`count: exact` 取总数，按买入日排序 | `f2eabc8` |
| 13 利息页 | 一笔结息只在最近一周写金额，更早的周写「M月D日存进余额」；零头改为「之前留下的零头」 | `f2eabc8` |
| 18 名册学号 | 数字、日期格式的学号单元格报错，「常规」格式不报错，偏短的学号只提示（PHASE-1 §6.5） | `f2eabc8` |
| 19 按商品名搜流水 | 匹配的流水按每 100 个 id 分批查询，客户端合并排序后分页 | `f2eabc8` |
| 新错误码与 `inferred` | `WEALTH_DAY_SETTLED`、商品价格的 `INVALID_INPUT`、补签的 `ATTENDANCE_OFF` 的文案；后台「理财」每日表标出按休市计入的日子；价格输入 1～1,000,000 | `ddce003`、`f2eabc8`；子会话全量 e2e 227 条通过 |

`f2eabc8` 的 CI（check、image、e2e 四份、publish）全部通过。

### 上线前仍需完成

- 正式服务器升级到包含本节迁移的版本后，按 PHASE-1.md §9.5 核对。

## 2026-11-28 · 正式服务器升级到 85d3847

带上 M24 理财六品种、M25 活期计息开关、M26 行长处理轧账和对应的前端（上一节「二期 M24～M26 收尾」验收过的 `5c33b27`，`85d3847` 只多了那一节文档）。正式服务器在本机 Docker 上，用 `/Users/huang/docker-data/dolphincloud/docker-compose.yml` 从 `src/` 构建，步骤同 PHASE-1.md §9.5；11月28日（周六）01:58 开始，不营业。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin health`、`dolphin check` 通过；账户 64 个、余额合计 1949 HTB、流水 61 笔、账号 88 个、库存 91 件、考勤 13 条、迁移 86 个；持有中的理财 0 笔，未到期的定期 1 笔 |
| 备份 | `dolphin-20261128-015859.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-0bd0690` |
| 升级 | `git -C src pull`（`0bd0690` → `85d3847`）、`docker compose build`、`docker compose up -d`；启动 5 秒内 `dolphin health` 通过，迁移从 86 个到 91 个，与仓库一致；启动日志没有 `not properly shut down` |
| 升级后 | `dolphin check` 通过；上述数字与升级前相同；`savings_interest_enabled` 为 `true`；`wealth_params` 为六个品种、`cap` 20；六个品种的净值 11月27日为 1，11月28日（周六，只计日基准）为 1.003184～1.005619；`https://dc.90016.top` 的 `/`、`/board`、`/clock`、`/transfer` 返回 200，`public_rates` 返回 `today` 和六个品种 |
| 行情 | 六个品种都从腾讯取到：A 股、国债、黄金、恒生指数到 11月27日，纳斯达克 100 到 11月25日（26日感恩节休市，27日的收盘北京时间 28日 06:00 后写入） |

回滚：在有人按新办法买卖理财之前，按 PHASE-1.md §9.5「回滚演练」第 5 步，用 `dolphin-cloud:prod-0bd0690` 启动，再用新镜像里的 `dolphin` 恢复上面的备份。

### 上线前仍需完成

- 向柜员说明理财的新办法：六个品种、按净值买卖、买入当天不能卖出。
- PHASE-2 §19 中需要现场确认的几项：看板 3 米外可读；各品种收盘后净值按时更新、基准收益随当周锚点变化；大屏时间与服务器相差不超过 1 秒；导出的 Excel 列与台账样表对齐。
- 其余同 11-21「试运行开始」一节。

## 2026-11-28 · 二期 M24～M26 收尾

M24 理财六品种、M25 活期计息开关、M26 行长处理轧账及对应的前端合入 `main` 后，在最终版本上一起跑完整套检查。正式服务器仍是 `0bd0690`，本次没有改动。

### 本次运行

镜像 `dolphin-cloud:be35`，构建自 `5c33b27`（构建 30 秒）。以下各脚本同时开始、各用自己的容器。

| 检查 | 结果 | 用时 |
| --- | --- | --- |
| `db-test.sh` | 通过，47 个 pgTAP 文件共 3440 项，含 `45_savings_switch.sql` 37 项、`46_president_cash_review.sql` 17 项、`47_wealth_products.sql` 140 项 | 78 秒 |
| `smoke-test.sh` | 通过，21 项 | 68 秒 |
| `E2E_SHARDS=3 e2e-test.sh` | 通过，219 条（69 + 73 + 77），没有跳过的用例；三份结束时 `dolphin check` 一致 | 6 分 22 秒 |
| `sim-test.sh` | 通过；六个品种各 134 个净值（csi300 0.943169～1.599558），最慢的 `run_daily` 250 毫秒、`run_weekly` 11.4 秒，一学期 192 秒 | 3 分 45 秒 |
| `rehearsal-test.sh` | 通过，10 项；停机补跑时六个品种各补上 5 天行情 | 76 秒 |
| `upgrade-test.sh 0bd0690` | 通过：迁移 86 → 91 个，升级前自动备份，余额与库存不变，`dolphin check` 一致，种子账号能登录 | 62 秒 |
| `rollback-test.sh 0bd0690` | 通过：升级后办理业务，回滚到 `0bd0690` 后结构与备份一致、余额与库存同备份，柜台照常办理 | 81 秒 |
| CI 45849813644（推送，`5c33b27`） | check、image、端到端 4 份全部通过，镜像已发布 | — |

升级的重点另在容器里核对：用 `0bd0690` 的镜像载入种子，在 11月9日～27日的工作日登记沪深 300 行情（缺 18 日，按休市计），买入三笔按期限的理财（11月10日 2 周稳健 30 HTB、11月10日 4 周进取 40 HTB、11月20日 2 周平衡 50 HTB），计到 11月19日；再在同一份数据上启动 `be35`。

| 重点 | 结论 |
| --- | --- |
| `wealth_params` | 升级后为 `{"cap":20,"products":[…]}`，六个品种的代码、名称、行情代码、倍率、加成与 PHASE-2.md §14.3 相同，档位已去掉 |
| 按期限买入的理财 | 三笔都标为 `csi300`、保留期限与档位，`buy_nav` 为空。升级后计到 11月27日的结果与在 `0bd0690` 上计到同一天逐项相同：第一笔 11月24日到期转回 31 HTB（「到期，盈 +1.67 HTB」，零头 0.67 记入 `interest_carry`），另两笔现值 41.58、53.74 HTB，计到 11月27日，继续持有 |
| 六个品种的净值 | 每个品种在迁移前一天（11月27日）一行 1.000000；11月28日为周六，只计日基准，各品种 1.003184～1.005619 |
| `check_balances` | 升级后与计息、到期之后都没有差异，`dolphin check` 一致 |
| 活期计息开关 | `savings_interest_enabled` 为 `true`，`savings_interest_switches` 没有记录；11月2日～28日每天 `saving_rate_on` 都等于当周锚点（与 `0bd0690` 的活期利率相同），计息结果等于 `floor(余额 × 锚点 / 7)`，已有的计息记录全部符合 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| M24 理财六品种 | 国债、黄金、沪深 300、创业板指、恒生指数、纳斯达克 100 各有每天的净值，按当前净值买入、卖出，T+1，没有期限；各品种按自己的收盘时刻取行情；按期限买入的理财照原规则到期 | 迁移 `20261218000000`～`20261218000200`；`47_wealth_products.sql`；后端 `e31fb6f`、`b89e82c`、`f224180`；设计系统 `ee3e972`、`f602643`；前端 `1b9e55d`（柜台与后台）、`75749e4`（学生端 `my_wealth`），M24 期间跳过的 e2e 已全部恢复 |
| M25 活期计息开关 | 银行管理员关闭、重新开启活期计息，关闭的日子利率为 0，按开关的历史补跑与更正 | 迁移 `20261216000000`；`45_savings_switch.sql`；后端 `324329e`；设计系统 `d40139f`、`0598b13`、`4aff776`；前端 `67055b1` |
| M26 行长处理轧账 | 行长与银行管理员一样复核轧账、强制下班，读轧账列表、现金表和待复核统计 | 迁移 `20261217000000`；`46_president_cash_review.sql`；后端 `d909a2c`；前端 `2462e68`、`661bc2a`、`857d193`、`5c33b27` |
| 测试修复 | `31_manual_entries.sql` 的结息用例在一周的每一天都成立 | `71673bf` |
| 学生利息页、四块利率看板、文件传输页 | 学生端「利息」页（暂停的日子显示为 0 的行）；`/board` 四块；文件传输分步上传 | 前端 `67055b1`、`456fd18`、`9654729`；文档 `d27169a`、`cce0b1d` |

### 已确认的取舍

| 事项 | 规则 |
| --- | --- |
| T+1 | 只禁止买入当天卖出，次日起随时按当前净值卖出；注销时不受限制 |
| 盘中价差 | 买卖都按当前（上一个计入日的）净值成交，当天行情不影响成交价；频繁买卖由风险提醒「频繁操作」提示 |
| 恒生指数、纳斯达克 100 | 直接按指数涨跌计，不计汇率 |
| 按期限买入的理财 | 升级时持有中的照原规则（沪深 300、锁定的档位与周基础收益）计到到期并自动转回活期，不再新开 |
| 净值起点 | 迁移前一天为 1；周末与休市日只计日基准，周末当天开始时即可计入 |

### 上线前仍需完成

- 正式服务器从 `0bd0690` 升级：选不营业的时段，升级前 `dolphin backup` 并记下账户、余额合计、流水、持有中理财的笔数与现值；升级后核对迁移为 91 个、上述数字不变、`dolphin check` 一致，第一次取行情后用 `dolphin jobs` 看六个品种都取到了（恒生指数、纳斯达克 100 的行情源要从正式服务器能访问）。
- 升级后一旦有人按新办法买卖理财，回滚到 `0bd0690` 会丢掉这些业务；需要回滚时只在开门营业前做。
- 向柜员说明理财的新办法：六个品种、按净值买卖、当天不能卖出、旧的按期限理财到期自动转回。
- PHASE-2 §19 中需要现场确认的几项：看板 3 米外可读；各品种收盘后净值按时更新、基准收益随当周锚点变化；大屏时间与服务器相差不超过 1 秒；导出的 Excel 列与台账样表对齐。

## 2026-11-21 · 试运行开始

正式服务器（`dc.90016.top`，`0bd0690`）进入试运行，保留现有数据：学生 64 名、工作账号 24 个、学期 1 个、11月2日～4日的流水 31 笔。异地备份和线上回滚演练暂不做。

### 正式上线前仍需完成

- 银行管理员在「货币」页登记银行期初现金（开门营业前按面额实点）。
- 流水导出按学校的台账样表对齐列名和顺序；现有 Excel 账本迁入后逐人核对。
- 柜台断网登记存款与纸质凭条核对；在真实大屏上核对利率看板与大屏时间；证书到期前确认自动续期。

## 2026-11-21 · 正式服务器给足停止宽限

正式服务器的 `docker-compose.yml` 加 `stop_grace_period: 2m`（PHASE-1.md §9.2），按 `docker stop -t 120 dolphincloud`、`docker compose up -d` 换容器。

| 检查 | 结果 |
| --- | --- |
| 换容器前 | 备份 `dolphin-20261121-030259.tar.gz.age`；账户 64 个、余额合计 2005 HTB、流水 31 笔、账号 88 个、库存 94 件、考勤 8 条、迁移 86 个 |
| 停止 | 5 秒停完；启动日志为 `database system was shut down`，没有恢复 |
| 换容器后 | `StopTimeout` 为 120；`dolphin health`、`dolphin check` 通过；上述数字不变；`/`、`/board`、`/clock`、`/transfer` 返回 200 |

## 2026-11-21 · 停止容器时 Postgres 正常关闭

### 本次运行

| 检查 | 结果 |
| --- | --- |
| 复现（`docker run` 不设宽限） | 循环 45 次：启动 → 写入一行 → `docker stop` → 再启动；9 次（20%）下次启动日志为 `database system was not properly shut down`，停止日志断在 supervisord 还在停前面的服务（多数刚停完 PostgREST）或 Postgres 刚开始写关闭检查点的地方。记录了 Docker 事件的 25 次里，8 次在 `kill 2`（SIGINT）后 3 秒收到 `kill 9`、退出码 137，其中 5 次 Postgres 还没写完关闭检查点 |
| 修复后（`--stop-timeout 120`） | 同样的循环 30 次全部正常关闭，退出码 0，停止用时 3～4 秒 |
| 本地 | `db-test.sh`、`smoke-test.sh`、`upgrade-test.sh 0bd0690`、`rollback-test.sh 0bd0690`、`rehearsal-test.sh` 通过 |
| CI 44794979932（推送，`0907f88`） | check、image（pgTAP、冒烟含 `docker restart` 后正常关闭）、端到端 4 份全部通过，镜像已发布 |
| CI 44795070026（手动触发，`0907f88`） | 性能、模拟、演练、从一周前的 `main` 升级、回滚、端到端 4 份全部通过 |

### 原因

镜像内的关闭流程本身正确：supervisord 是 PID 1，收到 `docker stop` 的 SIGINT（基础镜像 `postgres` 的 `STOPSIGNAL`）后按优先级从高到低逐个停止服务，最后给 Postgres 发 SIGINT（fast shutdown），`stopwaitsecs=60`。前面的服务停完要 2～3 秒（supervisord 每停一组最多等 1 秒的轮询）。本机 Docker Desktop 29.9.3 对没设宽限的容器只等 3 秒就 SIGKILL，Postgres 有时刚开始写关闭检查点就被杀掉。正式服务器的 compose 没有 `stop_grace_period`，今天 02:24 升级到 `0bd0690` 后的启动日志里也有这一行；当时 `dolphin check` 一致，数据完整。

### 完成的事项

| 事项 | 证据 |
| --- | --- |
| 部署说明给足停止宽限 | PHASE-1.md §9.2：`docker run` 加 `--stop-timeout 120`，docker compose 写 `stop_grace_period: 2m`，并说明停止顺序；README 的部署命令同步 |
| 测试按同样的宽限创建容器，没正常关闭即失败 | `smoke-test.sh` 的 `docker restart`、`rehearsal-test.sh` 的停机补跑、`upgrade-test.sh` 与 `rollback-test.sh` 换镜像前的 `docker stop`（与 `docker compose up -d` 换容器相同），之后的启动日志出现 `not properly shut down` 即判失败 |

### 正式服务器

`docker-compose.yml` 已加 `stop_grace_period: 2m`，见上一节「正式服务器给足停止宽限」。

## 2026-11-21 · 正式服务器升级到 0bd0690

带上 `bank_report` 提速（`e59459d`）、已结转学期的流水不能再冲正（`abc4d83`）和上线前演练脚本，步骤同 PHASE-1.md §9.5。

| 检查 | 结果 |
| --- | --- |
| CI 44786081523（推送，`abc4d83`） | check、image（pgTAP、冒烟）、端到端 4 份全部通过，镜像已发布 |
| CI 44786160144（手动触发，`abc4d83`） | 性能、模拟、演练、从一周前的 `main` 升级、回滚通过；e2e 第 4 份卡在安装 Playwright 后取消，同一提交的推送运行里已通过 |

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 一致；账户 64 个、余额合计 2005 HTB、流水 31 笔、账号 88 个、库存 94 件、考勤 8 条 |
| 备份 | `dolphin-20261121-022431.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-58e9435` |
| 升级 | 迁移从 84 个到 86 个，与仓库一致；`bank_report` 以 `jit=off` 运行 |
| 升级后 | `dolphin health`、`dolphin check` 通过；上述数字与升级前相同；`/`、`/board`、`/clock`、`/transfer` 返回 200 |

## 2026-11-21 · 上线前演练：学期结转与停机补跑

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 44786081523（`abc4d83`） | check、image（pgTAP、冒烟）、端到端 4 份全部通过，镜像已发布；第 3 份第一次卡在安装 Playwright 近 30 分钟，取消后重跑通过 |
| CI 44786160144（手动触发，`abc4d83`） | 性能、模拟、演练（51 秒）、从一周前的 `main` 升级、回滚通过；端到端同样卡在安装 Playwright，与上一行重复，已取消 |
| `docker/rehearsal-test.sh` | 通过，约 45 秒（含两个容器启动）；今天 11 月 21 日，窗口 11 月 5～20 日，学期一 11 月 13 日结束，B 从 15 日晚停到今天（5 天） |
| 本地 | `db-test.sh`（含 `44_closed_term_reversal.sql` 12 项）、`smoke-test.sh`、`upgrade-test.sh 58e9435`、`rollback-test.sh 58e9435`、`E2E_SHARDS=3 e2e-test.sh`（205 条）通过 |

### 完成的事项

| 事项 | 证据 |
| --- | --- |
| PHASE-2 §19「学期结转后……只能通过补录、编辑改动」 | 演练 1：结转前每天的任务没做完学期最后一天时 `TERM_OPEN_ITEMS`；结转不生成流水，结转前后除学期状态外逐行相同；6 名学生的余额、信用分（627、604、604、550、602、595）和 1 笔定期、1 笔理财、1 笔还款中与 1 笔逾期的贷款原样带到下学期；之后每天 6 条计息，11 月 16 日结息 5 笔、信用分 9 次、锚点 1.50%；`dolphin check` 一致；上学期报表期末 951 HTB 等于流水之和，流水按日期可查；直接写表 403，已结转学期不能修改、再结转（`TERM_CLOSED`）；柜员今天存款后上学期报表不变；补录 +10、编辑取款 40 → 30 后期末 971 HTB |
| PHASE-2 §19「服务器停机后重启，定时任务补跑的结果与没有停机时相同」 | 演练 2：B 重启后 `dolphin-jobs` 先取到停机期间 5 个开盘日的行情，再按 13 节的顺序补跑 11 月 15～20 日的每天任务和 16 日的每周任务；A、B 的余额、计息、更正、结息、锚点、信用分、定期、理财、贷款与还款计划、流水逐行相同，`dolphin check` 一致 |
| 已结转学期的流水不能冲正 | 演练发现银行管理员、行长仍能冲正上学期的流水，冲正后上学期报表的存款笔数、金额随之变化，与 §6.3 不符。迁移 `20261215000000_closed_term_reversal.sql`：日期落在已结转学期里的流水，`reverse_txn` 返回 `TERM_CLOSED`（风险提醒的「终止」随之失败）；编辑不受影响。测试 `44_closed_term_reversal.sql`；PHASE-2 §6.3、§10.9 |

### 发现的问题

- 停机演练中，`docker stop` 约三分之一的情况下 Postgres 没写完关闭检查点就随容器退出，下次启动日志为「database system was not properly shut down; automatic recovery in progress」。自动恢复后已提交的数据完整，`dolphin check` 一致，只是交易号的序列可能跳过若干号（演练的比对不含交易号）。原因待查。

### 上线前仍需完成

同 11-11 一节。

## 2026-11-21 · 全校规模的报表回到 5 秒以内

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 44771743561（手动触发，`e59459d`） | check、image（pgTAP、冒烟）、性能、从一周前的 `main` 升级、回滚通过；性能测试中 2000 名学生全年的 `bank_report` 用时 0.97 秒（`58e9435` 为 8.3 秒）；端到端第 2 份未通过：`public-pages.spec.ts:41` 期待参考指数为「—」，周六、周日看板显示「休市」 |
| CI 44768018266（`e59459d`） | check、image 通过；端到端第 2 份同上未通过，镜像未发布 |
| 本地 | `db-test.sh`（含 `43_bank_report_speed.sql`）、`smoke-test.sh`、`perf-test.sh`、`upgrade-test.sh 58e9435`、`rollback-test.sh 58e9435`、报表相关的 5 个 spec（30 条）通过 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| 报表提速 | `bank_report` 关闭 JIT（全年流水让估算成本超过 JIT 阈值，编译约 1.4 秒）；系统账号只读一次，业务笔数按 `is_business` 的条件逐笔判断，不再每笔调用两层 `security definer` 函数（约 1.9 秒）；`currency_state` 只调用一次 | 迁移 `20261214000000_bank_report_speed.sql`、`43_bank_report_speed.sql`（`e59459d`）；10 万笔流水上全年、一个学部、一个班、一位学生、午间时段五种范围的结果改前改后完全相同 |

### 上线前仍需完成

- `public-pages.spec.ts:41` 在周末要接受「休市」，修好后 `main` 的镜像才会发布。
- 其余同 11-11 一节。

## 2026-11-20 · 行长的冲正与指数登记权限、正式服务器升级到 58e9435

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 44761801730（手动触发，`58e9435`） | check、image（pgTAP、冒烟）、端到端 4 份、从一周前的 `main` 升级、回滚通过；性能测试未通过：2000 名学生全年的 `bank_report` 用时 8.3 秒，限 5 秒 |
| CI 44754860023（`58e9435`） | 全部通过，镜像已发布：行长的理财登记与四类冲正入口（前端） |
| CI 44718302983（`4186367`） | 全部通过：四类冲正只限银行管理员（后端 `83e4ca7`） |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| 四类冲正只限银行管理员 | 开户、定期转回、理财转回、调账只有银行管理员能冲正，行长 `FORBIDDEN`；存款、取款等照旧 | 迁移 `20261213000000_reverse_admin_only.sql`、`42_reverse_admin_only.sql`（`83e4ca7`）；设计系统 `4186367`；客户端与 e2e `58e9435` |
| 指数登记只限银行管理员 | 行长的理财页没有「登记」「登记指数涨跌」 | `522c11a`；设计系统 `8aded6d`；`58e9435` |

### 正式服务器

正式服务器（`dc.90016.top`）从 `545b8e9` 升级到 `58e9435`，带上 M13、M14、库存预警口径、M22、活期利率即锚点和上述权限，步骤同 PHASE-1.md §9.5。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 一致；账户 64 个、余额合计 2005 HTB、流水 31 笔、账号 88 个、库存 94 件、考勤 8 条 |
| 备份 | `dolphin-20261120-232809.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-545b8e9` |
| 升级 | 迁移从 70 个到 84 个，与仓库一致；`dolphin-jobs` 在运行；库存不足提醒的回填为 0 条 |
| 访问者 IP | compose 加 `DOLPHIN_PROXY_PROTOCOL: "192.168.0.0/20"`（容器所在的 Docker 网络），frpc 的 `[dolphincloud]` 加 `proxy_protocol_version = v2` 后重启 frpc，其他隧道随即重连；一次未完成的发送记下的是公网地址，不是网关 `192.168.0.1` |
| 升级后 | `dolphin health`、`dolphin check` 通过；上述数字与升级前相同；`/`、`/board`、`/clock`、`/transfer` 返回 200 |

### 上线前仍需完成

- `bank_report` 在 2000 名学生、一整年的范围内需要回到 5 秒以内（性能测试）。
- 其余同 11-11 一节。

## 2026-11-20 · 二期 M22 公开页面、活期利率即锚点、指数登记只限银行管理员

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 44714396091（`522c11a`） | check、image（pgTAP、冒烟）、端到端 4 份全部通过，镜像已发布；包含前端 `b540a20`、`de85e4b`、`514c209` 与后端 `3a8726e`、`522c11a` |
| CI 44585031711（`2b5be10`） | 全部通过：看板接口与活期即锚点（`dc3375b`） |
| CI 44575923595（`6a9dddf`） | 全部通过：M22 后端与文件传输细节 |
| 本地（`dolphin-cloud:be27`、`be28`、`be29`） | pgTAP 全部通过（`39_public_pages.sql`、`40_saving_rate_anchor.sql` 61 个、`41_wealth_record_admin.sql` 9 个）；冒烟（含一次真实上传与下载）；`upgrade-test.sh 545b8e9`、`rollback-test.sh 545b8e9`；端到端 204 个；`sim-test.sh` 一学期模拟 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| 利率看板 | `/board` 不用登录，便当盒式五块：活期、贷款（600～1000 分）、定期、指数、理财三档，标题带「实时」，每 60 秒更新 | `public_rates()`；迁移 `20261208000000_public_pages.sql`、`20261208000200_public_rates_board.sql`、`20261210000000_public_rates_current.sql`；设计系统 `RateBoard`；`public-pages.spec.ts`（`b540a20`、`514c209`） |
| 大屏时间 | `/clock` 按 `server_time()` 校准，整秒刷新，校准失败标「未校准」 | `server_time()`；设计系统 `BigClock` |
| 文件传输 | `/transfer` 不用登录，一次至多 20 个文件，4 位取件码 7 天内反复下载，到期由每日任务删除；按 IP 限制上传次数和输错次数，全站 5 GB；银行管理员在后台「文件」页提前删除并写原因 | 迁移 `20261208000000_public_pages.sql`、`20261208000100_transfer_details.sql`；`39_public_pages.sql`；PHASE-2.md 第 19 节勾选一条 |
| 活期利率 | 活期周利率等于本周锚点，与信用分无关；信用分只决定贷款额度和利率；储蓄系数参数删除 | 迁移 `20261209000000_saving_rate_anchor.sql`、`20261211000000_credit_curve_no_saving.sql`；`40_saving_rate_anchor.sql`；前端 `de85e4b` |
| 指数登记 | `record_wealth_day` 只限银行管理员，行长 `FORBIDDEN` | 迁移 `20261212000000_wealth_record_admin.sql`；`41_wealth_record_admin.sql` |

### 已确认的取舍

| 事项 | 规则 |
| --- | --- |
| 已计的活期利息 | 每天的利率随计息记录保存，迁移前的日子保持原利率，补录也按记下的利率更正 |
| 文件传输与备份 | 文件传输的文件和记录不进备份 |

### 上线前仍需完成

- 正式服务器的访问者 IP：frpc 为 TLS 透传，容器只看到网关地址，文件传输的限流由全站共用。上线时在 compose 加 `DOLPHIN_PROXY_PROTOCOL`、在 frpc 的 `[dolphincloud]` 加 `proxy_protocol_version = v2`，再用一次文件传输核对记下的 IP。
- 在真实大屏上核对看板 3 米外可读、时间与服务器相差不超过 1 秒，之后勾选第 19 节对应两条。
- 行长理财页去掉「登记」按钮（前端）。
- 其余同 11-11 一节；M13、M14、M22 尚未部署到正式服务器（线上 `545b8e9`）。

## 2026-11-20 · 二期 M14 货币登记与监控、经营看板、库存预警

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 44571813223（`4ff44ea`） | check、image（pgTAP、冒烟）、端到端 4 份全部通过，镜像已发布；包含前端 `1e66629` |
| CI 44514232769（`a958e3a`） | 全部通过：M14 后端 |
| CI 44557178644（`5bb5b8f`） | 全部通过：库存不足提醒与总览同口径 |
| 本地（`dolphin-cloud:be25`、`be26`） | pgTAP 全部通过（`37_currency_dashboard.sql` 92 个用例、`38_stock_low_listed.sql` 15 个）；冒烟；`upgrade-test.sh 545b8e9`、`rollback-test.sh 545b8e9`；端到端 194 个（前端子会话另跑 196 个）通过 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| 货币登记 | 银行管理员登记期初现金（一次）、发行、回收、销毁和更正，登记后不能修改；财务、行长只读 | 迁移 `20261206000000_currency_moves.sql`、`20261206000100_currency_functions.sql`（`547579e`） |
| 货币监控 | 按面额的银行应有现金与储蓄盒实点、流到学生手中的纸币、电子币余额与新增、兑付能力与提示线 `payout_ratio_min`；「货币」页与登记页 | `currency_overview()`；设计系统 v128、v131；`currency.spec.ts`（`1e66629`）；PHASE-2.md 第 19 节勾选一条 |
| 经营看板 | 总览顶部 6 个指标与最近 12 周业务，每个数等于同期报表；报表加入放款、还款、利息、定期、期末持有与银行现金 | `dashboard()`、`bank_report`；`37_currency_dashboard.sql`；PHASE-2.md 第 19 节勾选一条 |
| 库存预警 | 库存不足提醒与总览清单同口径：已上架且库存在安全库存或以下，新建、上架、库存降低、安全库存调高时各记一条 | 迁移 `20261207000000_stock_low_listed.sql`、`38_stock_low_listed.sql`、`risk.spec.ts`（`5bb5b8f`） |

### 已确认的取舍

| 事项 | 规则 |
| --- | --- |
| 阶段一的发行记录 | `currency_issues` 保留为历史，不计入监控与报表 |
| 期初现金之前的流水 | 不计入银行应有现金与电子币新增，已包含在点出的期初现金里 |
| 储蓄盒实点 | 每位柜员最近一次有实点的轧账之和（复核实点优先），不含金库 |

### 上线前仍需完成

- 流水导出的列名和顺序等学校的台账样表到后再对齐。
- 其余同 11-11 一节；M13、M14 尚未部署到正式服务器（线上 `545b8e9`）。

## 2026-11-20 · 二期 M13 风险提醒

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 44504928675（`2c90258`） | check、image（pgTAP、冒烟）、端到端 4 份全部通过，镜像已发布；包含后端 `5512807` 与前端 `8c7f001`、`2c90258` |
| CI 44377126625（`90f08eb`） | 全部通过：M13 后端 |
| 本地（`dolphin-cloud:be24`） | pgTAP 全部通过（`36_risk_alerts.sql` 115 个用例）；冒烟；`upgrade-test.sh 545b8e9`、`rollback-test.sh 545b8e9` 通过 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| 触发 | PHASE-2 §12.1 的 13 种提醒在发生时各记一条，同一事件只有一条；记录提醒不会让业务失败；阈值在 `risk_rules` | 迁移 `20261204000000_risk_alerts.sql`、`36_risk_alerts.sql`（`90f08eb`） |
| 处理 | 银行管理员「已查看」或「终止」（`handle_alert`），终止在一个事务里撤销（提前到期、冲正、强制下班、恢复参数、相反的信用分变动），失败时提醒保持未处理；行长只能查看 | 迁移 `20261204000100_risk_alert_functions.sql`、`20261205000000_risk_alert_bank_admin.sql`（`5512807`）；PHASE-2.md 第 19 节勾选一条 |
| 界面 | 后台「风险」页与提醒页、总览的未处理条数与最近 5 条（行长「查看」、银行管理员「去处理」）、参数页的风险提醒组 | 设计系统 v125、v127；`risk.spec.ts`（`8c7f001`、`2c90258`） |

### 已确认的取舍

| 事项 | 规则 |
| --- | --- |
| 只能「已查看」的种类 | `stock_low`、`cash_unbalanced`、`manual_entry`、`txn_correct`、`credit_switch` |

### 上线前仍需完成

同 11-11 一节；M13 尚未部署到正式服务器（线上 `545b8e9`）。

## 2026-11-19 · 银行管理员复核轧账、复核页与正式服务器升级到 545b8e9

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 44365658926（手动触发，`545b8e9`） | check、image（pgTAP、冒烟）、端到端 4 份、性能与模拟、从一周前的 `main` 升级、回滚全部通过 |
| CI 44362271773（`82f8281`） | 全部通过，镜像已发布：复核页与银行管理员复核的客户端 |
| CI 44351557842（`c3b4731`） | 全部通过：红绿只用于利率和行情的涨跌 |
| CI 44347192959（`7d49de9`） | 全部通过：银行管理员复核的后端 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| 银行管理员复核轧账 | `review_cash_count` 允许财务和银行管理员，行长、柜员 `FORBIDDEN`；复核人记为本人；总览的待复核统计给财务和银行管理员。后台其余函数与读取权限核查过，银行管理员都能用 | 迁移 `20261203000000_admin_cash_review.sql`、`35_admin_cash_review.sql`（`7d49de9`）、`cash.spec.ts`（`82f8281`）；PHASE-2.md 第 19 节勾选一条 |
| 复核页 | 复核单独成页：电脑上左栏核对、右栏这次上班；手机上一列；「复核通过」在 ActionBar；返回保留筛选；步进控件在窄处仍是一行 | 设计系统 v121～v123（`5ef03f0`、`9a0805d`）、`82f8281` |
| 红绿的范围 | 只用于理财的指数涨跌、收益率、持有盈亏和利率页的锚点与利率调整；其他带正负号的数用正文色 | 设计系统 v120（`ddda266`）、`c3b4731`；PHASE-2.md 第 16 节 |

### 已确认的取舍

| 事项 | 规则 |
| --- | --- |
| 复核页的现金表 | 电脑 1280 宽带侧栏时，右栏放不下「合计」一列，在表内横向滑动查看 |

### 正式服务器

正式服务器（`dc.90016.top`）从 `50c538d` 升级到 `545b8e9`，步骤同 PHASE-1.md §9.5。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 一致；账户 64 个、余额合计 2005 HTB、流水 31 笔、账号 88 个、库存 94 件、考勤 8 条 |
| 备份 | `dolphin-20261119-021647.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-50c538d` |
| 升级 | 迁移从 69 个到 70 个，`dolphin-jobs` 在运行 |
| 升级后 | `dolphin health`、`dolphin check` 通过；上述数字与升级前相同；`review_cash_count` 允许财务和银行管理员；站点返回 200 |

### 上线前仍需完成

同 11-11 一节。

## 2026-11-18 · 二期 M21 考勤签到与行长权限、红涨绿跌与正式服务器升级到 50c538d

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 44160434483（手动触发，`50c538d`） | check、image（pgTAP、冒烟）、端到端 4 份、性能与模拟、从一周前的 `main` 升级、回滚全部通过 |
| CI 44158653613（`50c538d`） | 全部通过，镜像已发布 |
| CI 44119484906（`2a417f8`） | 全部通过：M21 前端、作废判断与红涨绿跌的客户端 |
| CI 44113991015（`3c943e5`） | 全部通过：已作废与未通过的区分 |
| CI 44106496737（`6bc13fe`） | 全部通过：M21 后端 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| M21 参与考勤的身份 | 柜员、财务、库管、行长参与考勤；银行管理员、运维员不绑定工资账户、没有班次，工资标准只有四个身份 | `34_attendance_sign_in.sql`（`6bc13fe`）；PHASE-2.md 第 19 节勾选两条 |
| M21 签到 | 财务、库管、行长在「我的」签到当前班次（`sign_in_attendance`），待审；行长、银行管理员在考勤表点空格为他人签到（`makeup_attendance`），即时有效；不能签自己，行长的由银行管理员签 | `staff-attendance.spec.ts`（`14fdb7c`） |
| M21 作废 | 有效、未发工资的班次可作废，记下 `voided_at`、`voided_by`；审查不通过的这两列为空，界面分别写「已作废」「未通过」；以前作废的按审计日志补齐 | 迁移 `20261202000000_attendance_voided.sql`（`3c943e5`）、`b4f4109` |
| M21 行长权限 | 行长没有学生、人员、参数、日志页面；参数、工资标准、参与考勤开关、审查与发放工资的函数拒绝行长；审计日志对行长不可读 | `14_president.sql`、`34_attendance_sign_in.sql` |
| 红涨绿跌 | 带正负号的数正红负绿，0 不上色，正负号与文字照写；轧账差额、信用仪表盘、逾期标红保持原语义色 | 设计系统 v117（`2a417f8`）、客户端 `207f36d` |
| 报表时段测试 | 「每天到 0时5分」一步与运行时刻无关 | `reports.spec.ts`（`8690ad1`） |
| 依赖审计 | high 及以上公告不在放行名单就失败；放行名单只有 `GHSA-fc5q-39xc-vjpf`（picomatch，无修复版本，只在构建时用到，静态站点不含） | `.github/npm-audit.mjs`（`50c538d`）；PHASE-1.md §10 |

### 已确认的取舍

| 事项 | 规则 |
| --- | --- |
| 作废的范围 | 只作废有效的班次，待审的由银行管理员审查 |
| 银行管理员的工资账户 | 迁移时解除原有绑定，历史班次不动 |

### 正式服务器

正式服务器（`dc.90016.top`）从 `f5fa19a` 升级到 `50c538d`，步骤同 PHASE-1.md §9.5。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 一致；账户 64 个、余额合计 2005 HTB、流水 31 笔、账号 88 个、库存 94 件、考勤 7 条；没有银行管理员的考勤或工资账户绑定 |
| 备份 | `dolphin-20261118-035058.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-f5fa19a` |
| 升级 | 迁移从 67 个到 69 个，`dolphin-jobs` 在运行 |
| 升级后 | `dolphin health`、`dolphin check` 通过；上述数字与升级前相同；唯一一条未通过的柜员班次是审查不通过，未标为作废；工资标准为柜员、财务、库管、行长四行；站点返回 200 |

### 上线前仍需完成

同 11-11 一节。

## 2026-11-17 · 二期 M12 轧账、手机「全部功能」与正式服务器升级到 f5fa19a

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 44043643355（手动触发，`f5fa19a`） | check、image（pgTAP、冒烟）、端到端 4 份、性能与模拟、从一周前的 `main` 升级、回滚全部通过 |
| CI 43938641659（`4885228`） | check、image（数据库测试 33 个文件、冒烟）、端到端 4 份全部通过，镜像已发布 |
| CI 43894538043（`466ccfe`） | 全部通过 |
| `docker/upgrade-test.sh 1720db3`、`docker/rollback-test.sh 1720db3` | 在 `7c08b16` 上本地通过 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| M12 轧账 | 上班备用金默认取上次下班的实点（财务复核改过的按财务的数，`default_float`）；下班按面额录入实点、逐面额比对，不平时列出逐笔现金业务、写明原因才能下班；财务在「轧账」页复核，数目不同时以财务的为准；行长、银行管理员强制下班，之后由财务点数复核；隔天未复核标红；财务总览显示待复核与隔天未复核；冲正注记「其中 N 笔已于 HH:MM 冲正」 | `33_cash_review.sql`（`7c08b16`）、`cash.spec.ts`（`4885228`）；PHASE-2.md 第 19 节勾选一条 |
| 贷款详情罚息利率 | 柜台的 `loan` 带 `penalty_rate`；后台贷款详情按锁定利率 × 固定的罚息倍数计算，与服务器一致 | `26_loans.sql`（`7c08b16`） |
| 手机「全部功能」 | 财务、行长、银行管理员在手机页头有九宫格按钮，弹层列出全部入口；总览页不再列入口宫格 | `back-office.spec.ts`（`466ccfe`） |

### 按文档执行的规则

| 事项 | 规则 |
| --- | --- |
| 旧客户端下班 | `end_duty` 不传实点时照旧下班、不比对，由财务复核时录入（PHASE-2.md §15） |
| 强制下班的考勤 | 不另记班次，上班时记下的班次照常待审（PHASE-2.md §7.2） |
| 轧账页筛选 | 一次读出全部记录在客户端筛选；记录多了以后改为按日期范围向服务器取（代码里有 `shortcut:` 注释） |

### 上线前仍需完成

同 11-11 一节。

### 正式服务器

正式服务器（`dc.90016.top`）从 `1720db3` 升级到 `f5fa19a`，步骤同 PHASE-1.md §9.5。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 一致；账户 64 个、余额合计 2005 HTB、流水 31 笔、账号 88 个、库存 94 件、考勤 6 条 |
| 备份 | `dolphin-20261117-161809.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-1720db3` |
| 升级 | 迁移从 66 个到 67 个（`20261130000000_cash_review.sql`），`dolphin-jobs` 在运行 |
| 升级后 | `dolphin health`、`dolphin check` 通过；上述数字与升级前相同；站点返回 200 |

## 2026-11-16 · 二期 M20 取消假期限制与正式服务器升级到 1720db3

### CI

| 运行 | 结果 |
| --- | --- |
| 43856589264（手动触发，`1720db3`） | check、image（pgTAP、冒烟）、端到端 4 份、性能与模拟、从一周前的 `main` 升级、回滚全部通过 |
| 43854990548（推送，`1720db3`） | 全部通过，镜像已发布 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| M20 取消假期限制 | 活期计息、每周结息、锚点、信用分每周加减分、贷款在假期和没有学期时照常进行；学期开始后的第一个周一也照常；贷款最长 8 周、可以跨学期，结转时随学期转入；补录只限不早于开户；`NO_TERM`、`TERM_TOO_LONG` 删除 | `32_no_holidays.sql`（`ab6c3cd`）、`loan.spec.ts` 等（`57267e2`） |
| e2e 快照 | 停掉 `dolphin-jobs` 时连同取数子进程一起停；快照不含启动时取到的理财行情和锚点 | `1720db3` |

### 正式服务器

正式服务器（`dc.90016.top`）从 `cbbbf85` 升级到 `1720db3`，步骤同 PHASE-1.md §9.5。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 一致；账户 64 个、余额合计 2005 HTB、流水 31 笔、账号 88 个、库存 94 件、考勤 6 条、理财行情 10 天 |
| 备份 | `dolphin-20261116-193745.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-cbbbf85` |
| 升级 | 迁移从 65 个到 66 个，`dolphin-jobs` 在运行 |
| 升级后 | `dolphin health`、`dolphin check` 通过；上述数字与升级前相同；站点返回新版客户端；当前学期「2026学年第一学期」（9月1日～2月28日）已登记 |

迁移执行以前标为 `holiday` 的日子不回头重算；从 11月16日 起每天计息，下一个周一（11月23日）起结息、调整锚点、加减信用分。

回滚：用 `dolphin-cloud:prod-cbbbf85` 启动，再按 PHASE-1.md §9.5「回滚演练」第 5 步用新镜像里的 `dolphin` 恢复上面的备份。

## 2026-11-16 · CI 补跑与正式服务器升级到 cbbbf85

### CI

| 运行 | 结果 |
| --- | --- |
| 43833897658（手动触发，`cbbbf85`） | check、image（pgTAP、冒烟）、端到端 4 份、性能与模拟、从一周前的 `main` 升级、回滚全部通过 |
| 43833852703（推送，`cbbbf85`） | 全部通过，镜像已发布 |

补跑覆盖 GitHub Actions 停用期间推送的全部提交（`9b262c0`～`b079e52`）。第一次补跑（43831927199）冒烟测试在周一失败：新容器启动时先取理财行情，每周任务的补跑晚于测试里的 `dolphin jobs run`；`cbbbf85` 让冒烟测试先补跑一次再断言，应用行为不变。

### 正式服务器

正式服务器（`dc.90016.top`）从 `13d439b` 升级到 `cbbbf85`（二期 M16～M19），步骤同 PHASE-1.md §9.5。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 一致；账户 64 个、余额合计 2005 HTB、流水 31 笔、账号 88 个、库存 94 件、考勤 6 条 |
| 备份 | `dolphin-20261116-165845.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-13d439b` |
| 升级 | 迁移从 53 个到 65 个，`dolphin-jobs` 在运行 |
| 升级后 | `dolphin health`、`dolphin check` 通过；上述数字与升级前相同；`salary_rates` 10 行，信用分开启，定期周利率为默认值；站点返回含理财与补录的新版客户端 |
| 理财取数 | `dolphin jobs fetch` 从腾讯取到沪深 300，11月16日 收盘 −0.9085% 已写入 `wealth_days` |

回滚：用 `dolphin-cloud:prod-13d439b` 启动，再按 PHASE-1.md §9.5「回滚演练」第 5 步用新镜像里的 `dolphin` 恢复上面的备份。

学期还没登记：贷款和活期计息在银行管理员登记学期后才开始；定期和理财在假期里也能办理。

## 2026-11-15 · 二期 M19 手动补录与更正

### 本次运行

下表是推送前在本机的完整检查（镜像 `dolphin-cloud:be17`）；CI 补跑结果见 2026-11-16 一节，PHASE-2.md 第 19 节对应的一条已勾选。

| 检查 | 结果 |
| --- | --- |
| `docker/db-test.sh` | 31 个文件全部通过，`31_manual_entries.sql` 86 项 |
| `docker/smoke-test.sh` | 通过 |
| `E2E_SHARDS=3 docker/e2e-test.sh` | 173 个全部通过 |
| `docker/upgrade-test.sh 13d439b`、`docker/rollback-test.sh 13d439b` | 通过 |
| `docker/sim-test.sh` | 2000 名学生一学期，每天自检无差异；最慢的 `run_daily` 423 ms、`run_weekly` 5.1 s |

### 完成的事项

| 里程碑 | 内容 | 证据 |
| --- | --- | --- |
| M19 补录 | 银行管理员补录存款、取款、兑换、调账（`adjust`），记在原始发生时间，`entered_at` 记录入时间；时间不早于学期开始和开户；现在和历史余额都不为负；现金不进柜员的上班 | `31_manual_entries.sql` |
| M19 利息更正 | 已计息的每一天按更正后的活期重算，差额记在 `interest_adjustments`，下一次结息入账；补录早于计息、或在最近一次结息之后的，与当初就记对完全相同 | `31_manual_entries.sql` |
| M19 编辑 | 冲正原流水并按改好的内容记一笔新流水，都记在原流水的时间，`corrects` 关联；可改学生和类型 | `31_manual_entries.sql` |

### 按文档执行的规则

| 事项 | 规则 |
| --- | --- |
| 假期里的范围 | 从刚结束的学期开始日起；它结转后从结束日次日起（PHASE-2.md 10.11） |
| 跨过结息日的补录 | 当初会多（少）结的整数 HTB 在之后几天的利息不补，每天至多 0.01 HTB；15 天前补录 50 HTB、期间结息两次时少 0.06 HTB（PHASE-2.md 10.11） |
| 少算的利息 | 从之后的利息里扣，不从活期里扣，待入账利息可能暂时为负（PHASE-2.md 10.11） |

### 上线前仍需完成

同 11-15 · M16～M18 一节，另加：前端的补录、编辑页面与 e2e；CI 恢复后补跑本提交。

## 2026-11-15 · 二期 M16～M18

### 本次运行

下表是各会话推送前在本机的完整检查；CI 补跑结果见 2026-11-16 一节，PHASE-2.md 第 19 节对应的四条已勾选。

| 检查 | 结果 |
| --- | --- |
| `docker/db-test.sh` | 30 个文件全部通过（`f090d34`） |
| `docker/smoke-test.sh` | 通过 |
| `E2E_SHARDS=3 docker/e2e-test.sh` | 173 个全部通过（`0971208`） |
| `docker/upgrade-test.sh 13d439b`、`docker/rollback-test.sh 13d439b` | 通过（`f090d34`、`7b001d9`、`c1c7ace`） |
| `docker/sim-test.sh` | 2000 名学生一学期，10 月 1～7 日休市；829 笔理财合计比本金多 800 HTB，每天自检无差异，单次 `run_daily` 约 1 秒 |

### 完成的事项

| 里程碑 | 内容 | 证据 |
| --- | --- | --- |
| M16 定期定值 | 定期 2 / 4 / 12 / 24 / 48 周，周利率为银行管理员设定的固定值（`term_rates`），可以跨学期、假期照常计息，未到期的定期不阻碍结转 | `27_fixed_term.sql`（`189eff1`）、`term.spec.ts`（`ec4596f`） |
| M16 理财 | 每天按沪深 300 涨跌、所选档位（稳健 ×1、平衡 ×2、进取 ×4）和期限的基础收益变动，休市日只计基础收益，参数在买入时锁定；行情从腾讯、新浪取，取不到时按天手动登记；随时按现值赎回，到期转回活期 | `28_wealth.sql`（`9450ebd`、`09f8376`、`f090d34`）、`wealth.spec.ts`（`0971208`） |
| M17 信用分开关 | 银行管理员暂停后全体按 600 分计、不加减分，重新开启后恢复原分；暂停、恢复各记一条变动 | `29_credit_switch.sql`（`c1c7ace`）、`credit-switch.spec.ts`（`6bcca45`） |
| M18 全员考勤与工资 | 除运维员外各身份都能绑定工资账户、参与考勤；非柜员的班次由行长或银行管理员登记、可作废；工资按身份 × 班次（`salary_rates`） | `30_staff_attendance.sql`（`7b001d9`、`525962f`）、`attendance.spec.ts`（`b1143dc`） |
| 离线名册 | 断网时读名册立即失败，不再等 5 秒（`safeguards.spec.ts:197` 连跑 10 次通过） | `ec4596f` |

### 按文档执行的规则

| 事项 | 规则 |
| --- | --- |
| 理财基础收益 | 指数不涨不跌时，到期金额等于同期限定期利率加 1.5 个百分点按单利算的到期金额（PHASE-2.md 10.10） |
| 理财亏损 | 不设保护，最多亏光本金，现值不为负（用户决定） |
| 理财计入排名 | 排名、日均余额、锚点存款余额按本金计入（PHASE-2.md 10.10） |
| 登记班次 | 行长的班次只由银行管理员登记，银行管理员的只由行长登记，行长之间不互相登记（PHASE-2.md 第 3 节） |
| 东方财富 | 本机连不上，留作第三个行情来源；部署后在正式服务器上实测 `dolphin jobs fetch` |

### 上线前仍需完成

同 11-11 一节。

## 2026-11-13 · 正式服务器升级到 719f05e

正式服务器（`dc.90016.top`，容器 `dolphincloud`）从 `168bb19` 升级到 `719f05e`（代码同 `8951c22`，含二期 M6～M11），按 [PHASE-1.md](PHASE-1.md) §9.5 与 `docker-compose.yml` 里的步骤执行。

| 步骤 | 结果 |
| --- | --- |
| 升级前 | `dolphin check` 一致；账户 64 个、余额合计 2005 HTB、流水 31 笔、账号 87 个、库存 94 件 |
| 备份 | `dolphin backup` 生成 `dolphin-20261113-122746.tar.gz.age`（加密）；旧镜像另存为 `dolphin-cloud:prod-168bb19`，回滚时用 |
| 升级 | `git -C src pull`、`docker compose up -d --build`；迁移从 36 个到 53 个，`dolphin-jobs` 在运行 |
| 升级后 | `dolphin health`、`dolphin check` 通过；账户、余额合计、流水、账号、库存与升级前相同，64 名学生都有信用分；`dolphin jobs` 每天与每周任务处理到 11月12日，当前不在学期内；`https://dc.90016.top` 返回新版客户端 |

回滚：用 `dolphin-cloud:prod-168bb19` 启动，再按 PHASE-1.md §9.5「回滚演练」第 5 步用新镜像里的 `dolphin` 恢复上面的备份。

同日再升级到 `13d439b`（代码同 `349238a`，加入存折版第 3 页「利息 · 定期 · 贷款」，没有迁移）：升级前备份 `dolphin-20261113-131246.tar.gz.age`，旧镜像另存为 `dolphin-cloud:prod-719f05e`；升级后 `dolphin health`、`dolphin check` 通过，账户、余额合计、流水、库存不变，站点返回含新页面的客户端。

学期还没登记，定期、贷款和计息要在银行管理员登记学期后才能办理（PHASE-2.md 第 6 节）。

## 2026-11-12 · 二期 M11 贷款

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 运行 43230982409（提交 `8951c22`） | check、image（数据库测试 26 个文件、冒烟）、端到端 4 份共 152 个全部通过，镜像已发布 |
| `docker/upgrade-test.sh fccdee6`、`docker/rollback-test.sh fccdee6` | 在 `d8a6955` 上本地通过 |
| `docker/sim-test.sh` | 加入随机放款与还款：697 笔贷款，696 笔结清、1 笔逾期在册，还款 1464 笔（自动扣款 1088 笔）；锚点在 1.00%～2.00%，每天自检无差异，`run_daily` 最慢 1.6 秒 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| M11 贷款 | 柜台放款（存入账户或付现金配钞）、分期或一次还清、按天计息、还款（账户或现金）、多还重排计划；应还日自动扣款、逾期罚息与扣分；行长、银行管理员终止；放款与还款的冲正；有贷款不能开定期、不能注销；结转前提；自检核对贷款；柜台「贷款」面板、学生首页与「我的贷款」、后台「贷款」页 | `26_loans.sql`（`d8a6955`）、`client/e2e/loan.spec.ts` 6 个用例（`8951c22`）；PHASE-2.md 第 19 节勾选五条 |
| 排名与日均余额 | 都按活期 + 定期 − 未还贷款本金；锚点的存款余额不扣 | `26_loans.sql`（`d8a6955`）、`eb91cb0` |
| CI | check、image 与 4 份端到端同时运行，一次约 10 分钟；只改 Markdown 或 `docs/` 的推送不运行；`E2E_SHARDS` 本地分份 | CI 运行 43222997177（`a6dba63`） |

### 按文档执行的规则

| 事项 | 规则 |
| --- | --- |
| 借钱与排名、信用分 | 用户决定排名和日均余额都扣除未还贷款本金；排名可以为负，负的排在后面（PHASE-2.md 8.2、16.3） |
| 冻结、毕业 | 贷款照常自动扣款和加减分，不能在柜台还款（PHASE-2.md 10.6、16.1） |
| 注销 | 有未结清贷款时整批不执行，先结清（PHASE-2.md 10.2） |
| 逾期扣分 | 同一天几期一起逾期只扣一次 50 分（PHASE-2.md 8.2） |
| 风险提醒 | `loan_large`、`loan_overdue` 在 M13 加入 |

### 上线前仍需完成

同 11-11 一节。

## 2026-11-12 · 二期 M10 定期与利率参数

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 运行 43195709366（提交 `3c005ba`） | check 与 image 全部通过：数据库测试 25 个文件、冒烟测试、端到端 146 个通过 |
| `docker/upgrade-test.sh fccdee6`、`docker/rollback-test.sh fccdee6` | 在 `ed59ca7` 上本地通过 |
| `docker/sim-test.sh` | 加入随机开定期与提前支取：学期结束时定期全部转回活期，每天自检无差异 |

### 完成的事项

| 事项 | 内容 | 证据 |
| --- | --- | --- |
| M10 定期 | 柜台开定期（2、4、8 周，到期日不晚于学期末，锁定周利率）、`run_daily` 到期付息转回活期、提前支取按活期逐天计息；注销先转回再清零；冲正规则；排名、存款余额与日均余额含定期本金；结转前提；自检核对定期本金；流水说明写存期、到期日和实付利息 | `25_term_deposits.sql`（`9d245fc`、`ed59ca7`）、`client/e2e/term.spec.ts` 4 个用例（`4ecd290`）；PHASE-2.md 第 19 节勾选一条 |
| 利率参数 | 参数页「利率」只改初始锚点、锚点下限、锚点上限，其余计算参数固定，利率页分两组列出；学生「信用」页按 100 HTB 举例写各项利率 | `24_interest.sql`（`7b2b392`）、`client/e2e/rates.spec.ts` 6 个用例（`e5299d1`、`3c005ba`） |

### 按文档执行的规则

| 事项 | 规则 |
| --- | --- |
| 开定期与定期转回 | 是本人的钱在活期和定期之间转，不计入存入、支出统计（PHASE-2.md 16.3） |
| 冻结、毕业、注销 | 冻结、毕业的定期照常到期付息、不能提前支取；注销时未到期的定期按提前支取转回、不付利息（PHASE-2.md 10.2） |
| 提前支取的冲正 | 只由银行管理员或行长冲正，且不晚于原到期日（PHASE-2.md 10.9） |

### 上线前仍需完成

同 11-11 一节。

## 2026-11-12 · 二期 M7～M9

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 运行 43080464793（提交 `98e81c8`） | check 与 image 全部通过：数据库测试 25 个文件、冒烟测试、端到端 142 个通过 |
| `docker/sim-test.sh` | 2000 名学生跑满 18 周：锚点始终在 1%～4%，每天自检无差异，单次 `run_daily` 不超过 30 秒；CI 每周与性能测试一起运行（`1347546`） |

### 完成的事项

| 里程碑 | 内容 | 证据 |
| --- | --- | --- |
| M7 学期与定时任务 | 学期登记与结转（`upsert_term`、`close_term`）；`dolphin-jobs` 每天 00:05 运行 `run_jobs`，补跑按日期交替执行每日和每周任务；`dolphin jobs`、`dolphin jobs run`；后台「学期」页与任务失败提示 | `22_terms_jobs.sql`、冒烟测试（`6282847`、`9188973`） |
| M8 信用分 | 分数、`credit_curve`、每周规则、银行管理员手动调整；学生「信用」页、首页与存折的仪表盘、柜台人员卡片、后台「信用分」页与参数 | `23_credit.sql`（含一学期稳定存款 600 → 733）、端到端（`1753d32`、`c30959b`） |
| 种子账号 | 财务 `accountant01`、库管 `keeper01`；按身份核对各页面能否打开 | 端到端（`2dd2dd0`） |
| M9 利率与活期利息 | 每周一公布锚点并结息，每天计息到 0.01 HTB，学期最后一天结清；`interest_profile`、`rate_overview`；参数校验；自检核对利息；学生本周利率与待入账利息、后台「利率」页、各流水列表的「利息」 | `24_interest.sql`、`client/e2e/rates.spec.ts` 6 个用例（`74e7d05`、`98e81c8`）；PHASE-2.md 第 19 节勾选两条 |

### 按文档执行的规则

| 事项 | 规则 |
| --- | --- |
| 信用分 | 学期第一个周一不加减分，一学期 17 次；每周都存钱、余额 100 以上的学生从 600 涨到 733 分，额度 185 HTB（PHASE-2.md 8.2） |
| 锚点 | 在 M11 有贷款之前，存贷比为 0，锚点逐周降到下限 1% |
| 注销账户 | 注销前已计未结的利息不入账；冻结、毕业的账户照常结清（PHASE-2.md 9.4） |

### 上线前仍需完成

同 11-11 一节。

## 2026-11-11 · 二期 M7 开工前的收尾

### 本次运行

| 检查 | 结果 |
| --- | --- |
| CI 运行 42846896021（提交 `0253111`） | check 与 image 全部通过：数据库测试 21 个文件、冒烟测试、端到端 112 个通过 |
| `docker/rollback-test.sh` | 从 `fccdee6`（线上版本）和 `8b006ea`（一周前的 main）升级再回滚，都通过：库结构与备份时一致，余额、库存不变，种子账号能登录（`a54458a`）；CI 每周运行 |
| `docker/upgrade-test.sh fccdee6` | 通过 |

### 完成的事项

| 事项 | 证据 |
| --- | --- |
| 登录日志带设备与 IP（11-07 记录「发现的问题」第二条） | 登录成功后客户端调用 `note_login()` 补记设备号、IP 与 User-Agent；`supabase/tests/18_note_login.sql`、冒烟测试经 Caddy 实测、端到端「登录日志带设备、IP、UA」（`eba2ab3`、`a5f9917`）。「密码错误」的记录仍没有设备与 IP |
| 服务端越权矩阵 | `supabase/tests/20_rpc_matrix.sql`：38 个对外函数 × 12 种身份，593 条断言；14 张表直接写入全部被拒。修复：未登录可调用 pgcrypto 函数、非学生可读存款排名、停用或注销的学生仍可读本人数据（`20261111000300_rpc_access.sql`）；登记货币发行只限银行管理员（`20261111000400_issue_teacher_only.sql`） |
| 跨天未下班 | 上班开始日期早于今天时业务报 `STALE_DUTY`，柜台提示先下班（`17_stale_duty.sql`、端到端「跨天未下班 → 下班 → 重新上班 → 办理」） |
| 报表统计已注销人数 | `bank_report` 的 `students.closed`（`19_report_closed.sql`） |
| M6 上班备用金与下班现金表 | `21_cash_counts.sql`、`client/e2e/cash.spec.ts`（`39c745e`、`2dce647`、`28d509a`）；PHASE-2.md §19 第一条已勾选 |
| 测试脚本并行、80 端口跳转 | 各脚本的容器名带进程号、端口由 Docker 分配；冒烟测试断言 80 端口 308 跳转到 HTTPS（`6c148e1`） |
| 备份恢复 | `dolphin restore` 先恢复到新库再替换原库，升级新增的表、函数和外键不再阻碍恢复，也不会残留（`a54458a`） |
| 11-09 前端审查 | TASK-001～011 全部通过，见 [audit-2026-11-09-verification.md](../audit/audit-2026-11-09-verification.md) |

### 已确认的取舍（2026-11-10 用户确认）

以后审查遇到以下各项，按既定取舍处理，不作为新问题：

| 事项 | 决定 |
| --- | --- |
| 密码规则 | 至少 8 位、任意字符，不要求字母加数字 |
| 备份加密 | 未设置 `BACKUP_RECIPIENT` 时只提示，不拒绝启动；正式服务器已设置 |
| `closed_logins` 可查询任意账号 ID 是否已注销 | 不修：账号 ID 随机生成，无法猜测 |
| 第 5 次输错密码才提示锁定，可借此推断账号存在 | 不修：校内使用，风险低 |
| 前端错误上报（GATE-006） | 暂不加；试运行中问题难以复现时再定 |

### 上线前仍需完成

| 事项 | 负责 |
| --- | --- |
| GATE-005：在柜台 iPad（Safari）与后台电脑上实测长时间运行和 2000 页通知单 | 学校提供设备，前端提供测量步骤 |
| GATE-007：已打开的旧版页面在新版本发布后的更新用例 | 前端 |
| GATE-007：正式服务器回滚演练 | 用户安排，按 [PHASE-1.md](PHASE-1.md) §9.5「回滚演练」执行，结果记入本文件 |
| 异地备份 | 学校提供 NAS 或另一块磁盘，按 §9.4 挂载 `/data/backups` |
| 第 14、18、22 条 | 见下方 11-07 记录：试运行抽查、真实账本核对、证书第一次续期 |

## 2026-11-07 · 提交 809121c 及其后的验收补充

### 本次运行

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 数据库测试 | `docker/db-test.sh` | 15 个文件全部通过 |
| 端到端测试 | `docker/e2e-test.sh` | 78 个通过（Chromium、WebKit、手机宽度）；新增 `e2e/acceptance.spec.ts` 4 个通过 |
| 冒烟测试 | `docker/smoke-test.sh` | 11 项全部通过 |
| 性能测试 | `docker/perf-test.sh` | 2000 名学生、101,967 笔流水：学生首页查询 0.019 s，存款 0.010 s，取款 0.015 s，流水一页 0.007 s，一年全行报表 2.7 s；直接修改余额、库存、流水全部被拒绝 |
| 升级测试 | `docker/upgrade-test.sh fccdee6` | 从线上版本升级：先备份、迁移、余额与库存不变、对账通过、种子账号可登录 |
| 正式服务器 | `dolphin health`、`dolphin check`、证书与备份目录 | 健康；余额与库存与流水一致；每天 02:00 生成加密备份；证书 `*.90016.top` 有效至 2027-01-26 |

### 逐条结果

| # | 验收标准 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | 柜员登录后是搜索框；点学生进入办理；存款一点即办完，取款兑换再确认；余额与今日还可取一直可见 | 通过 | `counter.spec`「one visit」两条：登录即 `/counter` 搜索框，存款直接入账，取款与兑换弹出确认；学生卡片显示当前余额与「今日还可取」（`acceptance.spec` 断言了具体数额） |
| 2 | 连续办理多项，结束后回到搜索框并写明业务与余额 | 通过 | `counter.spec`：存款 + 兑换后「结束办理（已办 2 笔）」，提示「存款 +22；兑换 海豚书签 × 1 −10。当前余额 120 HTB」，搜索框获得焦点 |
| 3 | 按姓名、拼音首字母、班级、学号搜到；选中后大字显示姓名、班级、学号、余额 | 通过 | `src/lib/search.test.mjs`（学号、姓名、全拼、首字母、班级）；`counter.spec` 用首字母、姓名、学号进入办理 |
| 4 | 余额不足时取款和账户兑换无法提交，显示可用余额与差额 | 通过（本次修正） | 取款原来只写可用余额，现为「余额不足：可用余额 0 HTB，还差 5 HTB」；账户兑换按钮为「余额不足，还差 10 HTB」，可用余额在学生卡片上。`acceptance.spec` 第 2 条 |
| 5 | 取款超过单笔或单日限额无法提交，显示限额或今日剩余额度 | 通过 | `acceptance.spec` 第 1 条（界面）；`02_counter.sql`（服务器再次检查） |
| 6 | 账户兑换余额、库存、流水同时更新，失败都不变；同时兑换最后一件只成功一笔，另一笔「已售罄」 | 通过 | `03_purchase.sql`；`08_concurrency.sql`（两个连接同时购买）；界面文字见 `src/lib/errors.ts` 的 `OUT_OF_STOCK` |
| 7 | 现金兑换显示应付、已收、找零方案，余额不变 | 通过 | `counter.spec`「cash exchange」：找零 4 HTB（2 元 × 2 张）；`student.spec` 余额不变 |
| 8 | 成功的业务连同交易号进入办理单，可就地冲正 | 通过 | `counter.spec`：办理单显示交易号，在办理单上冲正兑换 |
| 9 | 网络重试重复提交只记一次账 | 通过 | `02_counter.sql`、`03_purchase.sql`「the resubmission」 |
| 10 | 柜员只能冲正本人当天的业务，银行管理员可以冲正他人或往日的 | 通过 | `04_reversal.sql` |
| 11 | 每个账号只有一种身份 | 通过 | `06_admin.sql`（含直接写表）、`05_rls.sql`、`13_audit_fixes.sql` |
| 12 | 同一设备确认「你是 xxx 吗？」即可来回切换，不输密码；退出一个不影响其他 | 通过 | `counter.spec`「切换账号」。按 §7.4，不输密码只适用于勾选了「在此设备保存登录」的账号；未保存的账号关闭应用后要重新输入密码 |
| 13 | 每种身份登录后先看到自己的总览页 | 通过 | 学生 `/student`、柜员 `/counter`、银行管理员与行长 `/admin`（已有测试）；财务、库管、运维员 `acceptance.spec` 第 3 条 |
| 14 | 断网时可登记存款，其他业务禁用并说明原因；恢复后上传，与纸质凭条一致 | 系统部分通过，待试运行 | `counter.spec` 三条离线测试。「与纸质凭条一致」在试运行周由银行管理员抽查 |
| 15 | 学生登录后 2 秒内看到余额和最近 10 笔；只能看到本人数据 | 通过 | 性能测试学生首页查询 0.019 s（全校规模）；`05_rls.sql` 学生只见本人 |
| 16 | 导入后用通知单初始密码登录，必须设新密码；之后本人不能再改，重置后得到新的初始密码 | 通过 | `admin.spec` 导入与首次登录、重置密码；`06_admin.sql`「after that the user cannot change it again」 |
| 17 | 连续输错 5 次锁定 15 分钟，重置后立即可登录 | 通过 | `09_login.sql`、冒烟测试、`admin.spec`「five wrong passwords」 |
| 18 | Excel 账本迁入后与原账本逐人核对一致 | 待上线 | 需要真实账本：导入后打印「期初余额核对表」逐人核对 |
| 19 | 任何角色都无法直接修改余额、库存或删除流水 | 通过 | `01_ledger_rules.sql`、`05_rls.sql`、性能测试通过 API 直接请求全部被拒绝 |
| 20 | 业务与管理操作在日志中可查到操作人、时间、设备 | 通过 | `acceptance.spec` 第 4 条；正式服务器最近两周 326 条业务与管理日志全部带设备与 IP，31 笔流水全部带设备 |
| 21 | 每日自动备份，`dolphin restore` 能恢复到备份时状态 | 通过 | 冒烟测试：加密备份 → 改动 → 用私钥恢复；正式服务器每天 02:00 有备份 |
| 22 | 容器重启、升级后数据完整，证书自动续期 | 重启与升级通过，续期待观察 | 冒烟测试重启、升级测试；证书由 Certd 推送、Caddy 自动重载，当前证书 2026-10-28 签发，第一次续期要到 2027 年 1 月前才能看到 |

### 发现的问题

- **已修正**：取款余额不足时没有写差额（第 4 条），已改为同时写可用余额与差额。
- **登录日志没有设备和 IP**：「登录成功」「密码错误」由 Auth 的登录钩子写入，钩子拿不到请求，所以这两类日志（最近两周 69 条）没有设备和 IP；其余业务与管理日志都有。登录不属于第 20 条所说的业务与管理操作，但排查被锁定的账号时会用到 IP。要补的话：登录后由前端调用一次函数，把设备与 IP 补到这次登录的记录上；密码错误的记录仍然拿不到。
