// 纯函数：插值、缓动。所有动画状态都由时间 t（秒）算出，不读任何外部状态。

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (k: number) => {
  const x = clamp(k);
  return x * x * (3 - 2 * x);
};
// 慢入慢出，比 smoothstep 更“重”：起步和收尾都更慢。
export const smoother = (k: number) => {
  const x = clamp(k);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
export const easeOutCubic = (k: number) => 1 - Math.pow(1 - clamp(k), 3);
export const range = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
