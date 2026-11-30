// K 线镜头：平面 K 线，镜头从几根放大的 K 线一路拉远，整段走势慢慢露出来，最后退到背景，“理财”亮起。
// 横轴：第 i 根在 x=i；纵轴：价格。所有状态只依赖时间 t（秒），同一帧永远画出同一张图。

import {Bar, DataParams, generateBars} from './data';
import {clamp, easeOutCubic, lerp, range, smooth, smoother} from './math';

export type Params = DataParams & {
  /** 开场画面横向能放下几根 */
  startSlots: number;
  /** 开场纵向缩放：每个指数点多少像素（按 1080p 计）。越小，开头的起伏越平 */
  startPxPerPoint: number;
  /** 开场时第一根在画面里的位置（横向 0–1，从左数） */
  startX: number;
  /** 开场时第一根开盘价在画面里的位置（纵向 0–1，从上数） */
  startY: number;
  /** 开场时新 K 线出现的位置（横向 0–1） */
  headStart: number;
  /** 结尾时新 K 线出现的位置（横向 0–1）；两者之间平滑右移 */
  headEnd: number;
  /** 拉远动作结束的时刻（秒），之后镜头静止 */
  zoomEnd: number;
  /** 柱宽占一格的比例 */
  barWidth: number;
  /** 影线在画面上的最短长度（按 1080p 的像素），拉远后小柱子也看得到影线 */
  minWick: number;
  /** 拉到最远时，整张图占画面高度的比例 */
  fitHeight: number;
  /** 退到背景后图表的亮度 0–1 */
  dimTo: number;
  /** “理财”字号（按 1080p 的像素） */
  titleSize: number;
};

export const defaultParams: Params = {
  count: 64,
  seed: 7,
  startPrice: 3000,
  ampStart: 0.0012,
  ampEnd: 0.032,
  ampCurve: 1.4,
  pattern: 'UUUUD UUUD UUUUDD',
  downRatio: 0.55,
  jitter: 0.12,
  wickRate: 0.8,
  wickLength: 0.55,
  minWick: 7,
  startSlots: 5,
  startPxPerPoint: 3,
  startX: 0.22,
  startY: 0.56,
  headStart: 0.66,
  headEnd: 0.95,
  zoomEnd: 23,
  barWidth: 0.6,
  fitHeight: 0.62,
  dimTo: 0.2,
  titleSize: 230,
};

// 设计系统 rise #c62828 / fall #0b6e4c 是给白底用的深色；黑底上取同色相的亮色。
const RISE = '#ff4650';
const FALL = '#19c58c';

const DIM_AT = 22.6;
const TITLE_AT = 23.4;

// 缓入缓出：正弦曲线，速度从 0 平滑升到最大再平滑降回 0，没有拐点上的突变。
const easeInOutSine = (k: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(k));

// 镜头：横向第 i 根在 x = ax + sx·i（画面宽度的比例）；纵向价格 p 在 y = 0.5 − sy·(p − cy)（画面高度的比例）。
type View = {ax: number; sx: number; cy: number; sy: number};
type Plan = {bars: Bar[]; born: number[]; view: (t: number) => View};

const planCache = new Map<string, Plan>();
export const getPlan = (p: Params): Plan => {
  const key = JSON.stringify(p);
  const hit = planCache.get(key);
  if (hit) return hit;
  const bars = generateBars(p);
  const N = bars.length;
  const lo = Math.min(...bars.map((b) => b.l));
  const hi = Math.max(...bars.map((b) => b.h));

  // 走势的平滑包络：对收盘价做三次多项式最小二乘拟合，整条曲线没有起伏。纵向镜头只跟它走，不跟单根 K 线。
  const coef = (() => {
    const m = 4;
    const A = Array.from({length: m}, () => new Array(m + 1).fill(0));
    bars.forEach((bar, i) => {
      const x = i / (N - 1);
      const pw = [1, x, x * x, x * x * x];
      for (let r = 0; r < m; r++) {
        for (let c = 0; c < m; c++) A[r][c] += pw[r] * pw[c];
        A[r][m] += pw[r] * bar.c;
      }
    });
    for (let c = 0; c < m; c++) {
      for (let r = c + 1; r < m; r++) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k];
      }
    }
    const out = new Array(m).fill(0);
    for (let r = m - 1; r >= 0; r--) {
      let v = A[r][m];
      for (let k = r + 1; k < m; k++) v -= A[r][k] * out[k];
      out[r] = v / A[r][r];
    }
    return out;
  })();
  const trend = (i: number) => {
    const x = Math.max(0, i) / (N - 1);
    return coef[0] + x * (coef[1] + x * (coef[2] + x * coef[3]));
  };

  // 结尾的构图：整张图居中，左右留白，纵向占 fitHeight。
  const slotsEnd = N * 1.16;
  const end = {sx: 1 / slotsEnd, ax: 0.5 - (N - 1) / 2 / slotsEnd, sy: p.fitHeight / (hi - lo), cy: (hi + lo) / 2};
  const start = {sx: 1 / p.startSlots, ax: p.startX, sy: p.startPxPerPoint / 1080};
  const cy0 = bars[0].o + (p.startY - 0.5) / start.sy;

  // 整段只有一个拉远动作：缩放按对数插值，横向位置线性移动，共用同一条缓入缓出曲线。
  // 新 K 线出现的位置在画面里从 headStart 平滑右移到 headEnd。
  // 纵向对准画面里那段走势（平滑包络）的中点，后段平滑过渡到结尾构图；不跟单根 K 线。
  const frame = (t: number) => {
    const u = easeInOutSine(range(t, 0, p.zoomEnd));
    const sx = Math.exp(lerp(Math.log(start.sx), Math.log(end.sx), u));
    const ax = lerp(start.ax, end.ax, u);
    const head = (lerp(p.headStart, p.headEnd, u) - ax) / sx;
    return {u, sx, ax, head};
  };
  const follow = (t: number) => {
    const {u, sx, ax, head} = frame(t);
    return (trend(-ax / sx) + trend(head)) / 2 + (cy0 - bars[0].o) * (1 - u);
  };
  // 包络中点和整张图的中点在结尾差一点，这点差值随镜头进度慢慢补上。
  const settle = end.cy - follow(p.zoomEnd);
  const view = (t: number): View => {
    const {u, sx, ax} = frame(t);
    const sy = Math.exp(lerp(Math.log(start.sy), Math.log(end.sy), u));
    return {sx, ax, sy, cy: follow(t) + settle * u};
  };
  const headIndex = (t: number) => frame(t).head;
  const born = bars.map((_, i) => {
    if (i <= headIndex(0)) return -1;
    let a = 0;
    let b = p.zoomEnd;
    for (let k = 0; k < 40; k++) {
      const m = (a + b) / 2;
      if (headIndex(m) < i) a = m;
      else b = m;
    }
    return b;
  });
  const plan = {bars, born, view};
  planCache.set(key, plan);
  return plan;
};

const canvases = new Map<string, HTMLCanvasElement>();
const scratch = (name: string, w: number, h: number) => {
  const key = `${name}:${w}x${h}`;
  let c = canvases.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    canvases.set(key, c);
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.shadowBlur = 0;
  ctx.clearRect(0, 0, w, h);
  return {c, ctx};
};

export const drawFrame = (canvas: HTMLCanvasElement, t: number, p: Params) => {
  const W = canvas.width;
  const H = canvas.height;
  const S = H / 1080;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  const plan = getPlan(p);
  const {bars} = plan;
  const N = bars.length;
  const v = plan.view(t);
  const slotPx = W * v.sx;
  const X = (i: number) => W * (v.ax + v.sx * i);
  const Y = (price: number) => H * (0.5 - v.sy * (price - v.cy));

  // 图表画在单独一层，结尾整体变暗、略微缩小、轻微虚化，退到背景里。
  const {c: chart, ctx: g} = scratch('chart', W, H);

  // 细横线：每 100 点一条，线距太密时淡出，只留每 500 点一条，帮助读出缩放。
  const top = v.cy + 0.5 / v.sy;
  const bottom = v.cy - 0.5 / v.sy;
  const fine = smooth(range(100 * v.sy * H, 40 * S, 90 * S));
  g.lineWidth = Math.max(1, S);
  for (let price = Math.ceil(bottom / 100) * 100; price <= top; price += 100) {
    const a = price % 500 === 0 ? 0.07 : 0.07 * fine;
    if (a <= 0.001) continue;
    g.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    const y = Math.round(Y(price)) + 0.5;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }

  // K 线
  const bw = Math.max(1.5 * S, slotPx * p.barWidth);
  const wickW = Math.max(1.5 * S, Math.min(3 * S, slotPx * 0.07));
  const radius = Math.min(bw * 0.12, 6 * S);
  for (let i = 0; i < N; i++) {
    const b = bars[i];
    const born = plan.born[i];
    if (t < born) break;
    const x = X(i);
    // 新的一根从开盘价长到收盘价，先快后慢落定。
    const gk = born < 0 ? 1 : easeOutCubic(range(t, born, born + 0.55));
    const alpha = born < 0 ? 1 : smooth(range(t, born, born + 0.18));
    const c = lerp(b.o, b.c, gk);
    const h = lerp(b.o, b.h, gk);
    const l = lerp(b.o, b.l, gk);
    if (x < -bw || x > W + bw) continue;
    g.globalAlpha = alpha;
    g.fillStyle = b.c >= b.o ? RISE : FALL;
    const y0 = Y(Math.max(b.o, c));
    const y1 = Y(Math.min(b.o, c));
    // 有影线的一端至少伸出 minWick 像素，随柱子一起长出来。
    const mw = p.minWick * S * gk;
    const yh = b.h > Math.max(b.o, b.c) ? Math.min(Y(h), y0 - mw) : y0;
    const yl = b.l < Math.min(b.o, b.c) ? Math.max(Y(l), y1 + mw) : y1;
    g.fillRect(x - wickW / 2, yh, wickW, Math.max(0, yl - yh));
    const bh = Math.max(2 * S, y1 - y0);
    g.beginPath();
    g.roundRect(x - bw / 2, (y0 + y1) / 2 - bh / 2, bw, bh, Math.min(radius, bh / 2));
    g.fill();
  }
  g.globalAlpha = 1;

  // 合成图表层：开场从黑里亮起；结尾变暗、缩小、虚化。
  const fadeIn = smooth(range(t, 0, 1.1));
  const dim = smoother(range(t, DIM_AT, DIM_AT + 2.4));
  ctx.save();
  ctx.globalAlpha = fadeIn * lerp(1, p.dimTo, dim);
  const sc = lerp(1, 0.93, dim);
  ctx.translate(W / 2, H / 2);
  ctx.scale(sc, sc);
  ctx.translate(-W / 2, -H / 2);
  if (dim > 0.01) ctx.filter = `blur(${(dim * 3 * S).toFixed(2)}px)`;
  ctx.drawImage(chart, 0, 0);
  ctx.restore();

  // “理财”：白字，金色微光。
  const k = smoother(range(t, TITLE_AT, TITLE_AT + 2.2));
  if (k > 0) {
    const size = p.titleSize * S;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    const s = lerp(0.965, 1, k);
    ctx.scale(s, s);
    ctx.font = `700 ${size.toFixed(1)}px "Noto Sans SC Launch"`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = '理财';
    const dy = size * 0.04; // 中文字形在 middle 基线上略偏上，往下补一点
    ctx.globalAlpha = k;
    if (k < 1) ctx.filter = `blur(${((1 - k) * 10 * S).toFixed(2)}px)`;
    ctx.shadowColor = 'rgba(255,194,51,0.6)';
    ctx.shadowBlur = 36 * S;
    ctx.fillStyle = 'rgba(255,194,51,0.45)';
    ctx.fillText(text, 0, dy);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,194,51,0.45)';
    ctx.lineWidth = 2 * S;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, dy);
    ctx.fillStyle = '#fff';
    ctx.fillText(text, 0, dy);
    ctx.restore();
  }
};
