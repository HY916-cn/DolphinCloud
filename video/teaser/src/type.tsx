// Kinetic type for the title cards, built only from the script's motions: M1 per glyph, M3 masks and strokes, M2.
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { C, EASE_BELL, EASE_IN, EASE_OUT, ramp, settle, titleText } from './ui';

type TextProps = { text: string; at: number; color?: string; size?: number; step?: number; style?: React.CSSProperties };
const glyphs = (text: string) => [...text];

// M1 glyph by glyph: each rises, sharpens and appears `step` frames after the one before.
export const Chars: React.FC<TextProps & { dy?: number; blur?: number; dur?: number }> = ({
  text, at, color = C.ink, size = 220, step = 3, dy = 48, blur = 20, dur = 27, style,
}) => {
  const f = useCurrentFrame();
  return (
    <span style={{ ...titleText(color, size), whiteSpace: 'nowrap', ...style }}>
      {glyphs(text).map((ch, i) => {
        const p = ramp(f, at + i * step, dur);
        return <span key={i} style={{ display: 'inline-block', opacity: p, transform: `translateY(${(1 - p) * dy}px)`, filter: `blur(${(1 - p) * blur}px)` }}>{ch}</span>;
      })}
    </span>
  );
};

// M3 mask: each glyph rises out of its own line from below, along the bell curve; `stairs` lifts glyph i by i × stairs px.
export const Rise: React.FC<TextProps & { stairs?: number; dur?: number }> = ({
  text, at, color = C.brand, size = 220, step = 3, stairs = 0, dur = 40, style,
}) => {
  const f = useCurrentFrame();
  const n = glyphs(text).length;
  return (
    <span style={{ ...titleText(color, size), display: 'inline-flex', alignItems: 'flex-end', whiteSpace: 'nowrap', paddingTop: stairs * n, ...style }}>
      {glyphs(text).map((ch, i) => {
        const p = ramp(f, at + i * step, dur, EASE_BELL);
        return (
          <span key={i} style={{ display: 'inline-block', overflow: 'hidden', padding: '0.06em 0', marginBottom: i * stairs }}>
            <span style={{ display: 'inline-block', transform: `translateY(${(1 - p) * 112}%)` }}>{ch}</span>
          </span>
        );
      })}
    </span>
  );
};

// M1 for a whole phrase from a deep blur, slower: the phrase comes into focus.
export const Focus: React.FC<TextProps & { dur?: number }> = ({ text, at, color = C.brand, size = 220, dur = 48, style }) => {
  const f = useCurrentFrame();
  const p = ramp(f, at, dur);
  return (
    <span style={{ ...titleText(color, size), display: 'inline-block', whiteSpace: 'nowrap', opacity: p, filter: `blur(${(1 - p) * 44}px)`, transform: `scale(${1.04 - 0.04 * p})`, ...style }}>{text}</span>
  );
};

// A Dolphin-blue block wiped open from the left (M3), its phrase appearing in white inside.
export const Highlight: React.FC<TextProps> = ({ text, at, size = 220, step = 3, style }) => {
  const f = useCurrentFrame();
  const p = ramp(f, at, 30, EASE_BELL);
  return (
    <span style={{ position: 'relative', display: 'inline-block', padding: `${size * 0.06}px ${size * 0.22}px ${size * 0.1}px`, ...style }}>
      <span style={{ position: 'absolute', inset: 0, background: C.brand, borderRadius: size * 0.22, clipPath: `inset(0 ${(1 - p) * 100}% 0 0 round ${size * 0.22}px)` }} />
      <span style={{ position: 'relative' }}><Chars text={text} at={at + 8} color="#fff" size={size} step={step} /></span>
    </span>
  );
};

// A stroke drawn under a phrase (M3), left to right.
export const Underline: React.FC<{ at: number; color?: string; thick?: number; dur?: number; style?: React.CSSProperties }> = ({ at, color = C.brand, thick = 18, dur = 40, style }) => {
  const f = useCurrentFrame();
  const p = ramp(f, at, dur, EASE_BELL);
  return <div style={{ height: thick, borderRadius: thick, background: color, transformOrigin: '0 50%', transform: `scaleX(${p})`, ...style }} />;
};

// The way a card leaves: a short ease-in fade with a little blur, ending at `end`.
export const Leave: React.FC<{ end: number; dur?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ end, dur = 12, children, style }) => {
  const f = useCurrentFrame();
  const q = ramp(f, end - dur, dur, EASE_IN);
  return <div style={{ position: 'absolute', inset: 0, opacity: 1 - q, filter: `blur(${q * 12}px)`, ...style }}>{children}</div>;
};

// A number that rolls from `from` to `to` with an ease-out (tabular figures, thousands separated).
export const Roll: React.FC<{ from: number; to: number; at: number; dur?: number; digits?: number; style?: React.CSSProperties }> = ({ from, to, at, dur = 40, digits = 0, style }) => {
  const f = useCurrentFrame();
  const v = from + (to - from) * ramp(f, at, dur, EASE_OUT);
  return <span style={{ fontVariantNumeric: 'tabular-nums', ...style }}>{v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}</span>;
};

// M2 with a scale from `s0`.
export const useSettle = (at: number, s0 = 0.96) => {
  const f = useCurrentFrame();
  const p = settle(f, at);
  return { opacity: p, transform: `scale(${s0 + (1 - s0) * p})` } as React.CSSProperties;
};
