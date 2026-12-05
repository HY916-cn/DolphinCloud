// The five motions of the script (M1–M5), the device frames and the recorded clips of the real Dolphin Cloud screens.
import React from 'react';
import { Easing, Freeze, Img, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame } from 'remotion';
import { FPS } from './time';

export const C = {
  sea: '#2abfd4', seaInk: '#006e83', seaSoft: '#d7f5fa', grapeInk: '#6e4993', grapeSoft: '#f3eaff', roseInk: '#903c61', roseSoft: '#ffe6ef',
  coin: '#ffc233', coinInk: '#895700', coinSoft: '#fdefcf', success: '#0b6e4c', successSoft: '#dcf5ea', danger: '#b23c0a', dangerSoft: '#ffe8dc',
  deep: '#0c1938', night: '#6ea0ff', line: '#d6e0fa', brandDeep: '#1546c4',
  surface: '#f4f7ff', raised: '#ffffff', cloud100: '#e2e9fc', cloud200: '#c9d6f8', cloud300: '#a9bdf0', cloud400: '#88a3e5',
  brand: '#1f5ff5', ink: '#13285c', inkSoft: '#4a5b85', bezel: '#0f1830',
};
export const FONT = '"Nunito Sans Variable", "Noto Sans SC Variable", sans-serif';

export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1); // M1
export const EASE_BELL = Easing.bezier(0.4, 0, 0.2, 1); // M3
export const EASE_SOFT = Easing.bezier(0.25, 0.1, 0.25, 1); // M4, waves
export const EASE_IN = Easing.bezier(0.4, 0, 1, 1); // exits

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const ramp = (f: number, start: number, dur: number, ease = EASE_OUT) => interpolate(f, [start, start + dur], [0, 1], { ...clamp, easing: ease });

// M2: a critically damped spring with a 0.35 s response (no overshoot).
export const settle = (f: number, start: number) =>
  f < start ? 0 : spring({ frame: f - start, fps: FPS, config: { stiffness: 322, damping: 36, mass: 1, overshootClamping: true } });

// M1: up 48 px (24 px at 1080p), opacity and blur 20 px → 0 on one progress, 27 frames; `out` fades it away (ease-in).
export const Reveal: React.FC<{ at: number; out?: number; children: React.ReactNode; dy?: number; style?: React.CSSProperties }> = ({ at, out, children, dy = 48, style }) => {
  const f = useCurrentFrame();
  const p = ramp(f, at, 27);
  const q = out === undefined ? 0 : ramp(f, out, 12, EASE_IN);
  return (
    <div style={{ opacity: p * (1 - q), transform: `translateY(${(1 - p) * dy - q * 16}px)`, filter: `blur(${(1 - p) * 20 + q * 12}px)`, ...style }}>
      {children}
    </div>
  );
};

// M2 as a wrapper: scale 0.96 → 1 and opacity.
export const Settle: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => {
  const f = useCurrentFrame();
  const p = settle(f, at);
  return <div style={{ opacity: p, transform: `scale(${0.96 + 0.04 * p})`, ...style }}>{children}</div>;
};

export const titleText = (color: string, size = 220): React.CSSProperties => ({
  fontFamily: FONT, fontWeight: 800, fontSize: size, letterSpacing: '-0.02em', lineHeight: 1.08, color, fontVariantNumeric: 'tabular-nums',
});

// The three waves of the design system (.dc-waves), drawn with its own wave path, rising from the bottom (M3).
const wavePath = 'M0 12C40 0 80 0 120 12S200 24 240 12V24H0Z';
export const WAVES = [
  { h: 56, color: C.cloud200, period: 360, amp: 20, shift: 0 },
  { h: 38, color: C.cloud300, period: 280, amp: 16, shift: 110 },
  { h: 20, color: C.cloud400, period: 220, amp: 12, shift: 50 },
];
// One wave layer `height` px tall (its crest included), with the slow drift of .is-drifting.
export const WaveLayer: React.FC<{ i: number; height: number; color?: string; scale?: number; y?: number }> = ({ i, height, color, scale = 7, y = 0 }) => {
  const f = useCurrentFrame();
  const l = WAVES[i];
  const drift = ((f / FPS) * (l.period / (24 - i * 7))) % l.period;
  const tile = encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 24' preserveAspectRatio='none'><path d='${wavePath}'/></svg>`);
  const mask = `url("data:image/svg+xml,${tile}") ${(l.shift - drift) * scale}px 0 / ${l.period * scale}px ${l.amp * scale}px repeat-x, linear-gradient(#000 0 0) 0 ${(l.amp - 1) * scale}px / 100% 100% no-repeat`;
  return <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height, background: color ?? l.color, WebkitMask: mask, mask, transform: `translateY(${y}px)` }} />;
};
export const Waves: React.FC<{ starts: [number, number, number]; dur?: number; scale?: number }> = ({ starts, dur = 48, scale = 7 }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 56 * scale }}>
      {WAVES.map((l, i) => <WaveLayer key={i} i={i} height={l.h * scale} scale={scale} y={(1 - ramp(f, starts[i], dur, EASE_SOFT)) * l.h * scale * 1.1} />)}
    </div>
  );
};

export const Logo: React.FC<{ size: number }> = ({ size }) => (
  <Img src={staticFile('logo.png')} style={{ width: size, height: size, display: 'block' }} />
);

type Mark = { label: string; t: number; x?: number; y?: number; tap?: boolean };
// `blank`: spans where a page was still loading (capture/blanks.py); the teaser holds the frame before each.
export type ClipMeta = { name: string; width: number; height: number; duration: number; marks: Mark[]; blank?: [number, number][] };
const metas: Record<string, ClipMeta> = {};
export const meta = (name: string): ClipMeta => (metas[name] ??= require(`../public/clips/${name}.json`));

// While a page is still loading (a blank span), the screen keeps the last frame before it, as a slow page would.
// Compared in whole clip frames, so no frame at a span's edge slips through on rounding.
const shownFrame = (m: ClipMeta, t: number) => {
  const n = Math.round(t * FPS);
  for (const [a, b] of m.blank ?? []) if (n >= Math.round(a * FPS) && n < Math.round(b * FPS)) return Math.max(0, Math.round(a * FPS) - 1);
  return n;
};
export const markT = (name: string, label: string, nth = 0) => {
  const m = meta(name).marks.filter((x) => x.label === label)[nth];
  if (!m) throw new Error(`${name}: no mark ${label}`);
  return m.t;
};

// One cut of a recorded clip: from composition frame `from` to `to`, the clip's time `t0` at `from`, at `rate`.
export type Seg = { clip: string; from: number; to: number; t0: number; rate?: number };
// Anchor a segment so the clip's mark lands on frame `at`.
export const anchored = (clip: string, label: string, at: number, from: number, to: number, rate = 1, nth = 0): Seg =>
  ({ clip, from, to, rate, t0: markT(clip, label, nth) - ((at - from) / FPS) * rate });
// A clip recorded on the beat grid: its beat 0 ('zero') on frame `from`, minus `lead` frames shown before it.
export const onBeat = (clip: string, from: number, to: number, lead = 0): Seg => anchored(clip, 'zero', from + lead, from, to);

// The composition frame where a segment shows the clip's mark.
export const frameOf = (seg: Seg, label: string, nth = 0) => seg.from + ((markT(seg.clip, label, nth) - seg.t0) / (seg.rate ?? 1)) * FPS;

// The screen of a device: the segment that holds the current frame, exact to the clip frame, with the taps shown.
export const Screen: React.FC<{ segs: Seg[]; w: number; h: number }> = ({ segs, w, h }) => {
  const f = useCurrentFrame();
  const seg = segs.find((s) => f >= s.from && f < s.to) ?? (f < segs[0].from ? segs[0] : segs[segs.length - 1]);
  const m = meta(seg.clip);
  const rate = seg.rate ?? 1;
  const t = Math.min(Math.max(seg.t0 + ((Math.min(f, seg.to - 1) - seg.from) / FPS) * rate, 0), m.duration - 1 / FPS);
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: C.surface }}>
      <Freeze frame={shownFrame(m, t)}><OffthreadVideo src={staticFile(`clips/${seg.clip}.mp4`)} muted style={{ width: w, height: h }} /></Freeze>
      {m.marks.filter((x) => x.tap && t >= x.t && t < x.t + 0.5 * rate).map((x, i) => {
        const age = (t - x.t) / rate; // seconds of screen time since the press
        const p = interpolate(age, [0, 0.45], [0, 1], { ...clamp, easing: EASE_OUT });
        const r = w * 0.022;
        return (
          <div key={i} style={{
            position: 'absolute', left: x.x! * w - r, top: x.y! * h - r, width: r * 2, height: r * 2, borderRadius: '50%',
            background: 'rgba(31,95,245,0.22)', border: `${w * 0.0022}px solid rgba(255,255,255,0.9)`,
            boxShadow: '0 4px 24px rgba(19,40,92,0.25)', opacity: 1 - p, transform: `scale(${0.72 + 0.5 * p})`,
          }} />
        );
      })}
    </div>
  );
};

// Device frames: the screen at a given width; the clip's own aspect sets the height.
type Kind = 'ipad' | 'phone' | 'display';
export const deviceSize = (kind: Kind, clip: string, width: number) => {
  const m = meta(clip);
  const sw = width, sh = (width * m.height) / m.width;
  const bez = kind === 'phone' ? sw * 0.045 : kind === 'ipad' ? sw * 0.022 : sw * 0.012;
  return { sw, sh, bez, ow: sw + bez * 2, oh: sh + bez * 2 };
};
// A device frame around any screen content, the screen sw × sh.
export const Shell: React.FC<{ kind: Kind; sw: number; sh: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ kind, sw, sh, style, children }) => {
  const bez = kind === 'phone' ? sw * 0.045 : kind === 'ipad' ? sw * 0.022 : sw * 0.012;
  const ow = sw + bez * 2;
  const outer = kind === 'phone' ? sw * 0.16 : kind === 'ipad' ? sw * 0.04 : sw * 0.016;
  const inner = kind === 'phone' ? sw * 0.125 : kind === 'ipad' ? sw * 0.022 : sw * 0.006;
  return (
    <div style={{
      position: 'absolute', width: ow, height: sh + bez * 2, borderRadius: outer, background: C.bezel, padding: bez, boxSizing: 'border-box',
      boxShadow: `0 ${ow * 0.02}px ${ow * 0.06}px rgba(19,40,92,0.22), 0 ${ow * 0.004}px ${ow * 0.01}px rgba(19,40,92,0.18), inset 0 0 0 ${Math.max(2, ow * 0.0012)}px rgba(255,255,255,0.12)`,
      ...style,
    }}>
      <div style={{ position: 'relative', width: sw, height: sh, borderRadius: inner, overflow: 'hidden', background: C.surface }}>{children}</div>
    </div>
  );
};
export const Device: React.FC<{ kind: Kind; segs: Seg[]; width: number; style?: React.CSSProperties }> = ({ kind, segs, width, style }) => {
  const { sw, sh } = deviceSize(kind, segs[0].clip, width);
  return <Shell kind={kind} sw={sw} sh={sh} style={style}><Screen segs={segs} w={sw} h={sh} /></Shell>;
};

// A design-system icon (public/icons, Lucide) in any colour, through a mask.
export const Icon: React.FC<{ name: string; size: number; color?: string; style?: React.CSSProperties }> = ({ name, size, color = C.brand, style }) => {
  const url = `url(${staticFile(`icons/${name}.svg`)}) center / contain no-repeat`;
  return <div style={{ width: size, height: size, background: color, WebkitMask: url, mask: url, flexShrink: 0, ...style }} />;
};

// A camera on a group: keyframes of a scale around a focus point (canvas px), eased with M4 over `dur` frames.
export type Key = { at: number; s: number; px: number; py: number; dur?: number };
export const useCamera = (keys: Key[]) => {
  const f = useCurrentFrame();
  const params = (k: Key) => ({ s: k.s, ox: (1 - k.s) * k.px, oy: (1 - k.s) * k.py });
  let cur = params(keys[0]);
  for (let i = 1; i < keys.length; i++) {
    const p = ramp(f, keys[i].at, keys[i].dur ?? 36, EASE_SOFT);
    if (p <= 0) break;
    const nx = params(keys[i]);
    cur = { s: cur.s + (nx.s - cur.s) * p, ox: cur.ox + (nx.ox - cur.ox) * p, oy: cur.oy + (nx.oy - cur.oy) * p };
  }
  return `translate(${cur.ox}px, ${cur.oy}px) scale(${cur.s})`;
};
