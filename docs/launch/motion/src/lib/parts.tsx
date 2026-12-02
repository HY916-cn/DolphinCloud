import {CSSProperties, ReactNode} from 'react';
import {IconName, ICONS} from './icons';
import {C, htb, shadow} from './theme';

/** 以 (x, y) 为中心放一个元素；s 缩放，r 旋转（度），sx/sy 挤压 */
export const At = ({
  x,
  y,
  s = 1,
  r = 0,
  sx = 1,
  sy = 1,
  o = 1,
  origin = 'center',
  z,
  children,
}: {
  x: number;
  y: number;
  s?: number;
  r?: number;
  sx?: number;
  sy?: number;
  o?: number;
  origin?: string;
  z?: number;
  children: ReactNode;
}) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      width: 0,
      height: 0,
      opacity: o,
      zIndex: z,
    }}
  >
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        transform: `translate(-50%, -50%) rotate(${r}deg) scale(${s * sx}, ${s * sy})`,
        transformOrigin: origin,
      }}
    >
      {children}
    </div>
  </div>
);

export const Icon = ({name, size, color = C.dolphin, stroke = 2}: {name: IconName; size: number; color?: string; stroke?: number}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{display: 'block'}}
    dangerouslySetInnerHTML={{__html: ICONS[name]}}
  />
);

/** 海豚币（金币） */
export const Coin = ({d, glow = 0}: {d: number; glow?: number}) => (
  <svg width={d} height={d} viewBox="0 0 100 100" style={{display: 'block', overflow: 'visible'}}>
    {glow > 0 && <circle cx="50" cy="50" r={50 + 16 * glow} fill={C.coin} opacity={0.28 * glow} />}
    <circle cx="50" cy="50" r="46" fill={C.coin} />
    <circle cx="50" cy="50" r="34" fill="none" stroke="#f0ad1c" strokeWidth="6" />
  </svg>
);

export const Card = ({w, h, children, style}: {w: number; h: number; children?: ReactNode; style?: CSSProperties}) => (
  <div
    style={{
      width: w,
      height: h,
      background: C.raised,
      borderRadius: 36,
      boxShadow: shadow,
      boxSizing: 'border-box',
      position: 'relative',
      ...style,
    }}
  >
    {children}
  </div>
);

export const SLOT_W = 210;
export const SLOT_H = 26;

/** 账户卡：标题 + 大数字 HTB */
export const Account = ({
  value,
  label = '我的账户',
  tone = 'normal',
  w = 560,
  h = 260,
  slot = false,
  slotGlow = 0,
  children,
}: {
  value: number | null;
  label?: string;
  tone?: 'normal' | 'danger';
  w?: number;
  h?: number;
  /** 顶边开一道投币口 */
  slot?: boolean;
  slotGlow?: number;
  children?: ReactNode;
}) => {
  const danger = tone === 'danger';
  return (
    <Card
      w={w}
      h={h}
      style={{
        padding: `${(h - 192) / 2}px 52px`,
        border: `6px solid ${danger ? C.danger : 'transparent'}`,
        background: danger ? C.dangerSoft : C.raised,
      }}
    >
      <div style={{fontSize: 36, fontWeight: 600, color: danger ? C.danger : C.inkMuted, lineHeight: '48px'}}>{label}</div>
      <div
        style={{
          marginTop: 16,
          display: 'flex',
          alignItems: 'baseline',
          gap: 18,
          color: danger ? C.danger : C.ink,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span style={{fontSize: 128, fontWeight: 800, lineHeight: '128px', letterSpacing: '-0.02em'}}>
          {value === null ? '' : htb(value)}
        </span>
        <span style={{fontSize: 44, fontWeight: 700, color: danger ? C.danger : C.inkMuted}}>HTB</span>
      </div>
      {slot && (
        <div
          style={{
            position: 'absolute',
            left: w / 2 - SLOT_W / 2,
            top: -SLOT_H / 2,
            width: SLOT_W,
            height: SLOT_H,
            borderRadius: 999,
            background: C.ink,
            boxShadow: slotGlow > 0 ? `0 0 ${36 * slotGlow}px ${10 * slotGlow}px rgba(255,194,51,${0.75 * slotGlow})` : undefined,
          }}
        />
      )}
      {children}
    </Card>
  );
};

/** 胶囊标签 */
export const Pill = ({
  children,
  color,
  bg,
  size = 44,
  pad = 28,
}: {
  children: ReactNode;
  color: string;
  bg: string;
  size?: number;
  pad?: number;
}) => (
  <div
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: size * 0.3,
      padding: `${size * 0.32}px ${pad}px`,
      borderRadius: 999,
      background: bg,
      color,
      fontSize: size,
      fontWeight: 800,
      lineHeight: 1.15,
      whiteSpace: 'nowrap',
      fontVariantNumeric: 'tabular-nums',
    }}
  >
    {children}
  </div>
);

/**
 * 海豚币纸币：海豚蓝卡片，左边一枚金色币徽，右边面额。宽高比 2:1。
 */
export const Note = ({w, value}: {w: number; value: number}) => (
  <div
    style={{
      width: w,
      height: w / 2,
      borderRadius: w * 0.07,
      background: `linear-gradient(135deg, #4d86ff 0%, ${C.dolphin} 55%, ${C.dolphinDeep} 100%)`,
      boxShadow: '0 14px 30px rgba(21, 70, 196, 0.32)',
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: `0 ${w * 0.09}px 0 ${w * 0.08}px`,
      boxSizing: 'border-box',
      color: '#fff',
    }}
  >
    <div style={{position: 'absolute', inset: w * 0.035, borderRadius: w * 0.045, border: '3px solid rgba(255,255,255,0.32)'}} />
    <div
      style={{
        width: w * 0.2,
        height: w * 0.2,
        borderRadius: 999,
        background: C.coin,
        boxShadow: `inset 0 0 0 ${w * 0.02}px #f0ad1c`,
      }}
    />
    <div style={{display: 'flex', alignItems: 'baseline', gap: w * 0.02, whiteSpace: 'nowrap'}}>
      <span style={{fontSize: w * 0.25, fontWeight: 900, lineHeight: 1, letterSpacing: '-0.02em'}}>{value}</span>
      <span style={{fontSize: w * 0.075, fontWeight: 800, opacity: 0.85}}>HTB</span>
    </div>
  </div>
);

/** 只显示 y < bottom 的部分：纸币进出投币口、盒口时用 */
export const ClipAbove = ({bottom, children}: {bottom: number; children: ReactNode}) => (
  <div style={{position: 'absolute', left: 0, top: 0, width: 1920, height: bottom, overflow: 'hidden'}}>{children}</div>
);

/** 银行（Lucide landmark 风格的描边画法） */
export const Bank = ({size, color = C.dolphin}: {size: number; color?: string}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" style={{display: 'block'}}>
    <path d="M3 21h18" />
    <path d="M5 18h14" />
    <path d="M6 10v8M10 10v8M14 10v8M18 10v8" />
    <path d="M12 2.5 20.5 8h-17z" fill={C.cloud100} />
  </svg>
);

/** 两个 #rrggbb 颜色按 k 混合 */
export const mix = (a: string, b: string, k: number) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, j) => Math.round(v + (pb[j] - v) * Math.min(1, Math.max(0, k))));
  return `rgb(${c.join(',')})`;
};

/** 每段顶上的标题 */
export const Header = ({children, o = 1, y = 150}: {children: ReactNode; o?: number; y?: number}) => (
  <At x={960} y={y} o={o}>
    <div style={{fontSize: 100, fontWeight: 900, color: C.ink, whiteSpace: 'nowrap', letterSpacing: '0.04em'}}>{children}</div>
  </At>
);

/** 挂锁：shackle 0 锁上，1 打开（锁梁抬起并转开） */
export const Padlock = ({w, shackle = 0}: {w: number; shackle?: number}) => (
  <svg width={w} height={w * 1.2} viewBox="0 0 100 120" style={{display: 'block', overflow: 'visible'}}>
    <g transform={`translate(${70} ${56 - 16 * shackle}) rotate(${-35 * shackle}) translate(${-70} ${-56})`}>
      <path d="M30 56 V38 a20 20 0 0 1 40 0 V56" fill="none" stroke={C.ink} strokeWidth="11" strokeLinecap="round" />
    </g>
    <rect x="12" y="52" width="76" height="62" rx="14" fill={C.coin} />
    <rect x="12" y="52" width="76" height="14" rx="7" fill="#fff3c9" opacity="0.7" />
    <circle cx="50" cy="80" r="8" fill={C.coinInk} />
    <rect x="46" y="82" width="8" height="18" rx="4" fill={C.coinInk} />
  </svg>
);

/**
 * 带锁的盒子：海豚蓝盒身，深蓝盒盖。open 0 盖着，1 盖子先抬起一点，再平移到右边，让出盒口。
 * 宽 w，盒身高 0.55w，盒盖高 0.16w；元素中心在盒身中心。
 */
export const BOX_BODY = 0.55;
export const Chest = ({w, open = 0}: {w: number; open?: number}) => {
  const bodyH = w * BOX_BODY;
  const lidH = w * 0.16;
  return (
    <div style={{width: w, height: bodyH, position: 'relative'}}>
      <div
        style={{
          position: 'absolute',
          left: -w * 0.03,
          top: -lidH + 6,
          width: w * 1.06,
          height: lidH,
          borderRadius: w * 0.05,
          background: C.dolphinDeep,
          transform: `translate(${w * 0.55 * open}px, ${-w * 0.1 * Math.sin(Math.PI * Math.min(1, Math.max(0, open)))}px)`,
          boxShadow: '0 8px 18px rgba(19,40,92,.18)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: `${w * 0.03}px ${w * 0.03}px ${w * 0.07}px ${w * 0.07}px`,
          background: `linear-gradient(180deg, ${C.dolphin} 0%, #1a52d8 100%)`,
          boxShadow: shadow,
        }}
      />
    </div>
  );
};

/**
 * 台历：撕页式。pos 可为小数：i + k 表示第 i 页正被撕下，k 为进度 0–1。
 * 旧页先往上提一点，再带着旋转往下掉并淡出；新页轻轻弹出。
 */
export const DeskCalendar = ({
  w,
  pos,
  pages,
  head = C.dolphin,
  red = 0,
}: {
  w: number;
  pos: number;
  pages: string[];
  head?: string;
  red?: number;
}) => {
  const h = w * 0.92;
  const headH = h * 0.26;
  const i = Math.max(0, Math.min(pages.length - 1, Math.floor(pos)));
  const k = pos - i;
  const cur = pages[i];
  const next = pages[Math.min(pages.length - 1, i + 1)];
  const headColor = red > 0 ? mix(head, C.danger, red) : head;
  const pageBg = red > 0 ? mix(C.raised, C.dangerSoft, red) : C.raised;
  const textColor = red > 0.5 ? C.danger : C.ink;
  const radius = w * 0.08;
  const pageStyle = (z: number): CSSProperties => ({
    position: 'absolute',
    left: 0,
    right: 0,
    top: headH,
    bottom: 0,
    background: pageBg,
    borderRadius: `0 0 ${radius}px ${radius}px`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: w * 0.2,
    fontWeight: 800,
    color: textColor,
    whiteSpace: 'nowrap',
    zIndex: z,
  });
  // 撕下的那页：0–0.12 上提，0.12–0.62 受重力下落、旋转，0.45 前淡出
  const lift = k < 0.12 ? Math.sin((k / 0.12) * Math.PI * 0.5) : Math.max(0, 1 - (k - 0.12) / 0.2);
  const fall = k <= 0.12 ? 0 : Math.min(1, Math.pow((k - 0.12) / 0.5, 2));
  const gone = Math.min(1, Math.max(0, (k - 0.2) / 0.25));
  // 新页在旧页淡出后弹出：0.9 → 1，略冲过头
  const r = Math.min(1, Math.max(0, (k - 0.42) / 0.45));
  const reveal = 0.9 + 0.1 * r + 0.05 * Math.sin(r * Math.PI);
  const revealO = Math.min(1, Math.max(0, (k - 0.42) / 0.15));
  return (
    <div style={{width: w, height: h, position: 'relative'}}>
      <div style={{position: 'absolute', inset: 0, borderRadius: radius, boxShadow: shadow, background: pageBg}} />
      {k > 0 && (
        <div style={pageStyle(1)}>
          <span style={{transform: `scale(${reveal})`, opacity: revealO}}>{next}</span>
        </div>
      )}
      <div
        style={{
          ...pageStyle(2),
          display: k === 0 || k < 1 ? 'flex' : 'none',
          transform: `translateY(${-w * 0.05 * lift + h * 0.8 * fall}px) rotate(${14 * fall}deg)`,
          transformOrigin: '50% 0',
          opacity: 1 - gone,
          boxShadow: k > 0 ? '0 12px 24px rgba(19,40,92,.16)' : undefined,
        }}
      >
        {cur}
      </div>
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: headH, background: headColor, borderRadius: `${radius}px ${radius}px 0 0`, zIndex: 3}} />
      {[0.3, 0.7].map((x) => (
        <div
          key={x}
          style={{
            position: 'absolute',
            left: w * x - w * 0.03,
            top: -w * 0.05,
            width: w * 0.06,
            height: w * 0.14,
            borderRadius: 999,
            background: C.ink,
            zIndex: 4,
          }}
        />
      ))}
    </div>
  );
};
