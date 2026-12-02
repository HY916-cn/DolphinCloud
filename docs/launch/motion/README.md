# 讲解动画

发布会里讲业务的动画（[拍摄脚本](../SHOOTING-SCRIPT.md) 第四、六节），每段一个合成，浅色底，无声。用 Remotion 渲染，画面是 React 和 SVG，所有状态只由当前帧算出，同一帧总是同一张图。工程结构和依赖与 [K 线镜头](../kline/) 相同。

## 准备

```bash
cd docs/launch/motion
npm install
cp ../kline/public/NotoSansSC.ttf public/NotoSansSC.ttf
```

Noto Sans SC 不进仓库（`.gitignore` 已忽略），渲染前放进 `public/`。`public/NunitoSans.woff2` 是 Nunito Sans 的拉丁子集（SIL OFL 1.1，取自 `@fontsource-variable/nunito-sans`），用于数字。

## 合成

25 fps，1920×1080；同名 `…4K` 为 3840×2160，画面相同，按高度等比放大。每段开头和结尾至少留 0.5 秒静帧。

| id | 时长 | 脚本 | 内容 |
| --- | --- | --- | --- |
| `Deposit` | 6 秒 | 四 · 存钱 | 一张 10 HTB 纸币竖起来投进账户卡顶上的投币口，账户 120 → 130 HTB |
| `Withdraw` | 5.5 秒 | 四 · 取钱 | 账户 130 → 120 HTB，纸币从投币口出来，落回原处 |
| `Interest` | 12 秒 | 六 · 利息 | 黑底大字“利息”，转亮后 100 HTB 存放一周，+2 HTB 飞进账户，102 HTB，利率每周 2% |
| `TermDeposit` | 13 秒 | 六 · 定期（第一个动画） | 先选期限 2/4/12/24/48 周，点中 4 周；100 HTB 放进盒子、上锁，日历翻过 4 周到期，盒子打开，钱回来，多出一枚比活期多的利息币 |
| `TermMaturity` | 8 秒 | 六 · 定期（第二个动画） | 到期日，锁打开，100 HTB 本金和一枚利息币回到账户 50 → 160 HTB |
| `CreditScore` | 8 秒 | 六 · 信用分 | 0～1000 仪表盘，600 分起；按时还钱 +30、常常存钱 +30，逾期 −50 |
| `Loan` | 8 秒 | 六 · 贷款（第一个动画） | 银行借出一张 20 HTB 纸币，过 4 周收回这张纸币和一枚利息币 |
| `LoanRepay` | 10 秒 | 六 · 贷款（第二个动画） | 还款日：余额够，自动扣 21 HTB；余额不够，日历变红、账户标红，逾期 |
| `RateSeesaw` | 13 秒 | 六 · 利率由谁决定 | 2% 在跷跷板上摆动；借钱的同学多了升到 2.3%，存款涨得快了降到 1.8%；刻度每周 1%～4% |

画面里的金额是示意数字，不对应真实利率参数。

## 音效

只在动作发生的那一帧响，轻而少，成片峰值约 −8～−15 dBFS，压在音乐和台词下面。文件取自 [`../sfx/`](../sfx/)（CC0，来源见那里的 README），复制在 `public/sfx/`；各段的音效写在场景文件开头的 `{/* 音效 */}` 一段，音量默认值在 `src/lib/sfx.tsx`。

## 预览与渲染

```bash
npm run dev            # Remotion Studio
npm run render:all     # 全部 1080p → out/<id>.mp4
npm run render:all:4k  # 全部 4K → out/<id>-4k.mp4
```

单帧：`npx remotion still Interest out/stills/Interest-215.png --frame=215`（第 N 秒是第 25N 帧）。

## 代码

- `src/lib/Stage.tsx`：加载字体，按 1920×1080 排版，4K 等比放大。
- `src/lib/math.ts`：缓动与动作（弹出略冲过头、落地挤压、起跳前的预备动作、抛物线飞行、数字滚动、阻尼摆动）。
- `src/lib/parts.tsx`：纸币、利息金币、账户卡（可带投币口）、撕页台历、带锁的盒子、银行等部件，都按设计系统的卡片样式画。
- `src/lib/sfx.tsx`：`<Sfx name at />` 在第 at 秒播放一个音效。
- `src/lib/icons.ts`：设计系统 `assets/Icons` 里的 Lucide 图标路径。
- `src/scenes/`：每段一个文件，开头的常量是各动作的时刻（秒）。

颜色取自设计系统 `tokens.json`：存入用 sea，取出、贷款用 grape，利息用 coin，成功和逾期用 success、danger，利率升降用 rise 红、fall 绿。
