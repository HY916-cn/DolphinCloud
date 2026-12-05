# 预告片工程

按 [TEASER-SCRIPT.md](../../docs/video/TEASER-SCRIPT.md) 制作的 1 分 58 秒预告片（3840×2160，60fps，Remotion）。设备里的画面全部是真实海豚云界面的录屏：在独立容器里跑当前镜像，加载演示数据，用 Playwright 按脚本操作并以 CDP 截屏录制。

## 制作步骤

1. 构建镜像并启动独立容器（与 `docker/e2e-test.sh` 相同的启动方式），加载 `supabase/seed.sql`，再依次加载 `capture/prep.sql`、`capture/prep2.sql`（演示学生、文创商品、利率锚点历史、利息记录）。
2. 录制素材：`BASE=https://localhost:<端口> node capture/scenes.mjs <场景…>`，输出到 `public/clips/<名称>.mp4` 和同名 `.json`（点击坐标与关键时刻）。录制顺序：学生端与公开页面（`home ranking anon book credit interest board transfer`）→ 柜台（`counter`，再 `quick`）→ 后台（`roles dashboard alerts`，`dash stills rates`）。录制会改变数据，后一场景依赖前一场景留下的状态。
3. 音乐：`capture/music.sh <两首 .m4a 所在目录>` 生成 `public/audio/mix.wav`。《Every Color》实测 125.1 BPM，从首个重拍 2.072s 起用 28 小节，第 17 小节正好是歌曲的 drop；《Keep Moving》实测 111.5 BPM，从 26.794s 起用 20 小节并微调到 111 BPM，片尾用 224.818s 起的最后一段直到歌曲自然结束。
4. 音效：`python3 capture/sfx.py public/sfx`（需要 numpy），全部程序合成。
5. 标志：`cp ../../design-system/project/assets/Logos/dolphin-cloud-logo.png public/logo.png`。
6. 检查与渲染：`node capture/stills.mjs 0.25 <帧号…>` 出检查图；`npx remotion render Teaser out/teaser.mp4` 出成片。

时间全部由 `src/time.ts` 的节拍函数给出（`a()` 为 125 BPM 段，`k()` 为 111 BPM 段，`c()` 为片尾副歌），素材用 `anchored()` 把录屏里的关键时刻对到指定拍点。
