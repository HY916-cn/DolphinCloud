import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {beatSpring, CLAMP} from './beat';
import {COLORS} from './tokens';

/**
 * Apple-style two-beat split kinetic title card:
 * Beat 1 (`startFrame`): first clause pops in cleanly in deep ink.
 * Beat 3 (`accentFrame`, +2 beats): second clause lights up in Dolphin Blue with crisp spring.
 */
export const SplitTitleCard: React.FC<{
  first: string;
  second: string;
  startFrame: number;
  accentFrame: number;
  endFrame: number;
}> = ({first, second, startFrame, accentFrame, endFrame}) => {
  const frame = useCurrentFrame();
  if (frame < startFrame || frame >= endFrame) return null;

  const p1 = beatSpring(frame, startFrame, {leadFrames: 2, stiffness: 260, damping: 18});
  const p2 = beatSpring(frame, accentFrame, {leadFrames: 2, stiffness: 260, damping: 17});
  const showSecond = frame >= accentFrame - 2;

  const exitOpacity = interpolate(frame, [endFrame - 3, endFrame], [1, 0.92], CLAMP);

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 42%, #ffffff 0%, ${COLORS.surface} 72%)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: exitOpacity,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'center',
          gap: 12,
          fontSize: 88,
          fontWeight: 800,
          letterSpacing: '0.025em',
          lineHeight: 1.18,
        }}
      >
        <span
          style={{
            color: COLORS.ink,
            opacity: interpolate(p1, [0, 0.45, 1], [0, 1, 1], CLAMP),
            transform: `translateY(${interpolate(p1, [0, 1], [28, 0])}px) scale(${interpolate(
              p1,
              [0, 1],
              [0.94, 1],
            )})`,
            display: 'inline-block',
          }}
        >
          {first}
        </span>
        <span
          style={{
            color: COLORS.dolphin,
            opacity: showSecond
              ? interpolate(p2, [0, 0.45, 1], [0, 1, 1], CLAMP)
              : 0,
            transform: showSecond
              ? `translateY(${interpolate(p2, [0, 1], [28, 0])}px) scale(${interpolate(
                  p2,
                  [0, 1],
                  [0.92, 1],
                )})`
              : 'translateY(28px) scale(0.92)',
            display: 'inline-block',
          }}
        >
          {second}
        </span>
      </div>
    </AbsoluteFill>
  );
};
