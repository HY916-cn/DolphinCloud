// 纯函数：插值、缓动。所有动画状态都由时间 t（秒）算出，不读任何外部状态。

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** t 在 [a, b] 里走到哪儿，0–1 */
export const range = (t: number, a: number, b: number) => clamp((t - a) / (b - a));

// 慢入慢出（重的东西起步和停下都慢）
export const inOut = (k: number) => {
  const x = clamp(k);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
// 快进慢停：出现、落定
export const out = (k: number) => 1 - Math.pow(1 - clamp(k), 3);
// 慢起快走：离开、下落
export const easeIn = (k: number) => Math.pow(clamp(k), 3);
// 冲过头再回来：小元素弹出（跟随动作）
export const back = (k: number, s = 1.7) => {
  const x = clamp(k) - 1;
  return 1 + (s + 1) * x * x * x + s * x * x;
};

/** 从 at 开始 dur 秒内弹出：0 → 1，略冲过头 */
export const pop = (t: number, at: number, dur = 0.45) => back(range(t, at, at + dur));
/** 淡入 */
export const fade = (t: number, at: number, dur = 0.3) => out(range(t, at, at + dur));

/** 落地挤压：at 时刻落地，返回 [scaleX, scaleY]，衰减的弹性振动 */
export const squash = (t: number, at: number, amount = 0.18, dur = 0.5) => {
  if (t < at || t > at + dur) return [1, 1] as const;
  const k = (t - at) / dur;
  const s = amount * Math.cos(k * Math.PI * 2.5) * Math.pow(1 - k, 2);
  return [1 + s, 1 - s] as const;
};

/** 预备动作：at 前 pre 秒先往反方向缩一点，返回 0–1 的反向量 */
export const anticipate = (t: number, at: number, pre = 0.25) =>
  t < at - pre || t > at ? 0 : Math.sin(range(t, at - pre, at) * Math.PI);

/** 沿抛物线从 a 飞到 b，弧高 h（向上为正）。返回位置和沿切线的旋转（度） */
export const arc = (k: number, a: [number, number], b: [number, number], h: number) => {
  const e = inOut(k);
  const x = lerp(a[0], b[0], e);
  const y = lerp(a[1], b[1], e) - h * 4 * e * (1 - e);
  return {x, y};
};

/** 数字滚动：from → to，快进慢停，取整 */
export const roll = (t: number, at: number, dur: number, from: number, to: number) =>
  Math.round(lerp(from, to, out(range(t, at, at + dur))));

/** 阻尼摆动：从 at 开始，幅度 amp，周期 period 秒，衰减时间常数 tau */
export const wobble = (t: number, at: number, amp: number, period = 0.5, tau = 0.35) =>
  t < at ? 0 : amp * Math.sin(((t - at) / period) * Math.PI * 2) * Math.exp(-(t - at) / tau);
