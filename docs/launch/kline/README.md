# K 线镜头

发布会 One more thing 段落的 K 线镜头（[拍摄脚本](../SHOOTING-SCRIPT.md) 9.2 节），27 秒，黑底，无台词。平面示意 K 线，红涨绿跌：开场是几根放大的、几乎是平的 K 线，镜头用一个连续的缓入缓出动作慢慢拉远，新的 K 线在右侧依次出现，像台阶一样稳步走高，涨跌越来越大，最后停在高处。拉到最远时镜头几乎静止，整张图变暗、退到背景，“理财”在正中亮起。

用 Remotion 渲染，画面由 Canvas 2D 逐帧计算，同一帧总是画出同一张图。

## 准备

```bash
cd docs/launch/kline
npm install
cp ~/Library/Fonts/NotoSansSC-VariableFont_wght.ttf public/NotoSansSC.ttf
```

字体文件不进仓库（`.gitignore` 已忽略），渲染前放进 `public/`。

## 数据

K 线是生成的示意图，不是真实行情。`src/data.ts` 用固定种子的伪随机数（mulberry32）生成，同一组参数每次渲染都得到同一组 K 线。

- 每根的开盘等于上一根收盘，柱子大小按振幅曲线从 `ampStart` 平滑变大到 `ampEnd`。
- 涨跌按 `pattern` 循环（U 涨 D 跌），跌的那根是涨的 `downRatio` 倍，所以走势像台阶一样稳步向上；最后两根固定为涨。
- 上下影线各按 `wickRate` 的比例出现，长度是实体的 `wickLength` 倍再乘 60%–100%；画面上至少伸出 `minWick` 像素，拉远后小柱子也看得出是 K 线。种子只决定柱子大小的细微浮动（`jitter`）和影线的有无与长短。

默认 64 根，从 3000 点涨到约 5160 点（+72%），最后一根收在全段最高。

## 镜头

- 横向缩放、纵向缩放和第一根的位置共用同一条正弦缓入缓出曲线（0 到 `zoomEnd` 秒），整段只有一个拉远动作，中途不停、不回弹。
- 新 K 线出现的位置从 `headStart` 平滑右移到 `headEnd`，出现的节奏由镜头推出，先疏后密，也是平滑的。
- 纵向对准画面里那段走势的平滑拟合曲线（收盘价的三次多项式拟合），不跟单根 K 线跳动。
- 变暗从 22.6 秒开始，“理财”从 23.4 秒亮起，这时拉远已基本结束。

## 预览

```bash
npm run dev
```

在 Remotion Studio 里选 `KLine`（1920×1080）或 `KLine4K`（3840×2160），右侧可以改参数。

## 渲染

```bash
npx remotion render KLine out/kline.mp4
npx remotion render KLine4K out/kline-4k.mp4
```

单帧：`npx remotion still KLine out/stills/t23.png --frame=575`（25 fps，第 N 秒是第 25N 帧）。两个规格画面相同，像素尺寸按画面高度等比放大。

## 可调参数

`src/scene.ts` 里的 `defaultParams`，也可以在 Studio 里改：

| 参数 | 作用 |
| --- | --- |
| `count` | K 线根数 |
| `seed` | 随机种子，只影响柱子大小的细微浮动和影线位置 |
| `startPrice` | 第一根的开盘价（指数点） |
| `ampStart`、`ampEnd` | 第一根、最后一根的涨跌幅，`0.032` 即 3.2% |
| `ampCurve` | 振幅曲线指数：1 是匀速变大，越大前段越平、后段越猛 |
| `pattern` | 涨跌节奏，U 涨 D 跌，循环使用，空格忽略 |
| `downRatio` | 跌的那根相对涨的大小 |
| `jitter` | 柱子大小的随机浮动，`0.12` 即 ±12% |
| `wickRate` | 上、下影线各自出现的比例 0–1 |
| `wickLength` | 影线长度相对实体的比例 |
| `minWick` | 影线在画面上的最短长度（按 1080p 的像素） |
| `startSlots` | 开场画面横向放得下几根 |
| `startPxPerPoint` | 开场纵向缩放（每个指数点多少像素），越小开头越平 |
| `startX`、`startY` | 开场时第一根在画面里的位置（0–1） |
| `headStart`、`headEnd` | 新 K 线出现的横向位置，开场和结尾各一个，之间平滑过渡 |
| `zoomEnd` | 拉远动作结束的时刻（秒） |
| `barWidth` | 柱宽占一格的比例 |
| `fitHeight` | 拉到最远时整张图占画面高度的比例 |
| `dimTo` | 退到背景后图表的亮度 |
| `titleSize` | “理财”字号 |

变暗和文字出现的时刻是 `src/scene.ts` 开头的常量 `DIM_AT`、`TITLE_AT`。

## 颜色

设计系统的 `rise #c62828`、`fall #0b6e4c` 是给白底用的深色，黑底上取同色相的亮色；“理财”白字，带金色 `#ffc233` 的微光。
