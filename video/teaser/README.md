# 预告片工程

按 [TEASER-SCRIPT.md](../../docs/video/TEASER-SCRIPT.md) 制作的 1 分 50 秒预告片（3840×2160，60fps，共 6631 帧，Remotion）。开头 8 小节按起承转合导入（海豚币扇形 → 手工表格的三枚痛点签 → 海浪升起、“海豚银行，正式上云。”与三枚胶囊 → 胶囊汇成海豚云图标，“你好，海豚云。”撞进第 9 小节的 Drop）；每个业务模块先用原创动态图形讲清机制（`src/concepts.tsx`），再接真实界面的高光；字卡各有一种排法和入场（`src/type.tsx`：逐字入场、遮罩升起、蓝色色块擦出、描线、阶梯、分隔线、虚焦变清）。设备里的画面全部是真实海豚云界面的录屏：在独立容器里跑当前镜像，加载演示数据，用 Playwright 按脚本一步一步操作，以 CDP 截屏录制，每个实机镜头是一条完整的连续录屏：从静止画面开始，一步一步操作，结果落定后停留一秒以上再切走，成片里按 1.0× 原速从头播放，不剪接、不变速。概念动画与字卡同样先完成入场，再停留到切换。

## 制作步骤

1. 构建镜像并启动独立容器（与 `docker/e2e-test.sh` 相同的启动方式），加载 `supabase/seed.sql`，再依次加载 `capture/prep.sql`、`capture/prep2.sql`、`capture/prep3.sql`（演示学生、文创商品、利率锚点历史、利息记录、库存现金与最近 12 周的业务）。
2. 录制素材：`BASE=https://localhost:<端口> node capture/scenes.mjs counter term home student book board transfer loan admin stills`，输出到 `public/clips/<名称>.mp4` 和同名 `.json`（拍点、点击位置与关键时刻），以及 Bento 宫格用的 `st-*.png`。录制会改变数据，按这个顺序跑，后一场景依赖前一场景留下的状态。
   - 每个场景的操作排在音乐拍格上（`r.at(拍)`，一拍 0.48 秒），滚动用缓入缓出的逐帧滚动（`r.scroll`），所以成片只需把片段的第 0 拍对到小节起点。
   - 录制时页面以 1/2 速度运行（CSS 动画经 CDP `Animation.setPlaybackRate`，脚本的时钟、`requestAnimationFrame` 和定时器经 `timeShim`），操作间隔同样放宽，编码时再恢复 1.0×；每个 60fps 帧取当时屏幕上的那一帧，滚动和弹层动画逐帧连续。倍数可用环境变量 `SLOW` 调整。
   - 录制时页面里所有「理财」相关内容都会打码：利率看板的理财栏整栏模糊，其他页面的理财项模糊（`rec.mjs` 的 `maskWealth`）。
3. 空白加载帧：`python3 capture/blanks.py public/clips/*.mp4`（需要 numpy），把页面切换时内容区空白的时段写进片段的 `.json`，成片播放时跳过。
4. 音乐：`python3 capture/music.py "<…/Every Color.m4a>"`（需要 numpy）生成 `public/audio/mix.wav`。《Every Color》实测 125.1 BPM、首个重拍 2.072 秒，保持音高微调到 125 BPM：成片第 1～48 小节是原曲第 9～56 小节，第 9 小节正好落在副歌的 Drop；开头一小节音量渐起、两小节内低通从 600 Hz 打开；第 48 小节低通从 18 kHz 扫到 350 Hz 并送入长混响，混响余韵在第 49～51 小节保持约 −26 dBFS；第 51 小节第 4 拍用副歌首拍的反向混响托起；第 52 小节起接原曲最后的副歌（原曲第 115 小节，220.777 秒）直到结尾和弦，补一段混响尾音，在 1:50.52 收住。
5. 音效：`python3 capture/sfx.py public/sfx`（需要 numpy），全部程序合成。
6. 标志与图标：`cp ../../design-system/project/assets/Logos/dolphin-cloud-logo.png public/logo.png`；`mkdir -p public/icons && cp ../../design-system/project/assets/Icons/*.svg public/icons/`（概念动画用设计系统的图标）；片尾的学校与海豚银行标志在 `public/brand/`。
7. 检查与渲染：`node capture/stills.mjs 0.25 <帧号…>` 出检查图；`npx remotion render Teaser out/teaser.mp4 --crf 14` 出成片。片尾署名页可单独导出复用：`npx remotion render Outro out/outro.mp4 --crf 14`（4.92 秒，无声，实色底，与成片最后 295 帧相同）。

时间全部由 `src/time.ts` 的 `bar(小节, 拍)` 给出；`onBeat()` 把录屏的第 0 拍对到小节起点，`frameOf()` 给出录屏里某个时刻在成片中的帧，音效就放在那一帧。
