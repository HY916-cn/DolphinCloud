# 海豚云发布会预告片（Remotion 工程）

剧本与拍点定义见 [SHOOTING-SCRIPT.md](./SHOOTING-SCRIPT.md)。当前合成 `Bars1To14` 覆盖前 14 小节（`0:00.00–0:26.88`，共 672 帧 @ 25fps，严格对齐《Every Color》125 BPM 拍格：1 拍 ＝ 12 帧，1 小节 ＝ 48 帧）。

## 准备与运行

```bash
cd docs/teaser
npm install
npm run dev          # 自动同步 client 字体与原版设计系统样式，打开 Remotion Studio
npm run render       # 渲染 1080p → out/teaser-bars-1-14.mp4
npm run render:4k    # 渲染 4K    → out/teaser-bars-1-14-4k.mp4
```

如需将本地已获授权的《Every Color》音轨直接混入预览视频，可将音频放入 `public/music/every-color.mp3`（从 `0:00.00` 前奏首音对齐），渲染时传入参数：

```bash
npx remotion render src/index.ts Bars1To14 out/teaser-bars-1-14.mp4 --props='{"musicSrc":"music/every-color.mp3"}'
```

## 音效来源（Freesound CC0，48 kHz 单声道 WAV，已去除前导静音）

| 文件 | 用途 | 来源 |
| --- | --- | --- |
| `public/sfx/paper.wav` | 纸币入画摇曳、电子存折翻开 | [fs:369960](https://freesound.org/s/369960/) CC0 |
| `public/sfx/chime.wav` | 纸币触水首拍清亮泛音 | [fs:562196](https://freesound.org/s/562196/) CC0 |
| `public/sfx/whoosh.wav` | 海浪阶梯翻涌、字卡切入、多端滑入 | [fs:878248](https://freesound.org/s/878248/) CC0 |
| `public/sfx/sub-drop.wav` | 第 4 小节第 4 拍低频重拍收束 | [fs:428073](https://freesound.org/s/428073/) CC0 |
| `public/sfx/tap.wav` | 面额连跳、按钮重拍按下、四色标签与存折行卡点 | [fs:171697](https://freesound.org/s/171697/) CC0 |
| `public/sfx/tick.wav` | 库存递减、三端余额飞速滚轮 | [fs:721514](https://freesound.org/s/721514/) CC0 |
| `public/sfx/success.wav` | 柜台存款成功弹出 | [fs:638851](https://freesound.org/s/638851/) CC0 |
| `public/sfx/snare-cut.wav` | 第 14 小节第 4 拍军鼓收拍断曲 | [fs:16345](https://freesound.org/s/16345/) CC0 |
