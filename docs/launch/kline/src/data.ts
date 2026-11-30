// 生成的示意 K 线：像设计过的图，不像真实行情。
// 每根的开盘等于上一根收盘，柱子大小按振幅曲线从极小平滑变大；涨跌按 pattern 循环，
// 像台阶一样稳步向上，回落少而短；影线规整，长度按实体比例。固定种子，同一组参数永远得到同一组 K 线。

export type Bar = {o: number; c: number; h: number; l: number};

export type DataParams = {
  /** K 线根数 */
  count: number;
  /** 随机种子：只影响柱子大小的细微差别和哪几根带影线 */
  seed: number;
  /** 第一根的开盘价（指数点） */
  startPrice: number;
  /** 第一根的涨跌幅，0.001 表示 0.1% */
  ampStart: number;
  /** 最后一根的涨跌幅 */
  ampEnd: number;
  /** 振幅曲线指数：1 是匀速变大，越大前段越平、后段越猛 */
  ampCurve: number;
  /** 涨跌节奏，U 涨 D 跌，循环使用；最后两根固定为涨 */
  pattern: string;
  /** 跌的那根相对涨的大小 */
  downRatio: number;
  /** 柱子大小的随机浮动，0.1 表示 ±10% */
  jitter: number;
  /** 带影线的比例 0–1（上下影线分别抽取） */
  wickRate: number;
  /** 影线长度相对实体的比例，每根在 60%–100% 之间浮动 */
  wickLength: number;
};

// mulberry32：32 位种子的小型伪随机数发生器。
const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const generateBars = (p: DataParams): Bar[] => {
  const n = Math.max(4, Math.round(p.count));
  const rnd = mulberry32(p.seed);
  const pat = p.pattern.toUpperCase().replace(/[^UD]/g, '') || 'U';
  const bars: Bar[] = [];
  let price = p.startPrice;
  for (let i = 0; i < n; i++) {
    const up = i >= n - 2 || pat[i % pat.length] === 'U';
    const amp = p.ampStart + (p.ampEnd - p.ampStart) * Math.pow(i / (n - 1), p.ampCurve);
    const size = amp * (1 + p.jitter * (rnd() * 2 - 1)) * (up ? 1 : p.downRatio);
    const o = price;
    const c = o * (up ? 1 + size : 1 - size);
    const body = Math.abs(c - o);
    const top = rnd() < p.wickRate ? body * p.wickLength * (0.6 + 0.4 * rnd()) : 0;
    const bottom = rnd() < p.wickRate ? body * p.wickLength * (0.6 + 0.4 * rnd()) : 0;
    bars.push({o, c, h: Math.max(o, c) + top, l: Math.min(o, c) - bottom});
    price = c;
  }
  return bars;
};
