import React from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {beat125, beatPulse, beatSpring, CLAMP} from './beat';
import {COLORS} from './tokens';

const WATER_Y = 665;

function buildWavePath(
  topY: number,
  amplitude: number,
  wavelength: number,
  phasePx: number,
): string {
  const pts: string[] = [`M -80 1200`, `L -80 ${topY.toFixed(1)}`];
  for (let x = -80; x <= 2000; x += 24) {
    const rad = ((x + phasePx) / wavelength) * Math.PI * 2;
    const y = topY + Math.sin(rad) * amplitude;
    pts.push(`L ${x} ${y.toFixed(1)}`);
  }
  pts.push(`L 2000 1200 Z`);
  return pts.join(' ');
}

/**
 * Real double-sided Mingde Dolphin Banknote (sky-blue 1 HTB note scanned front & back).
 * Uses CSS preserve-3d + backfaceVisibility: 'hidden' so rotating around Y shows
 * the real back engraving first and smoothly flips onto the three-dolphins front face.
 */
const RealDoubleSidedBanknote: React.FC<{
  shimmerProgress: number;
}> = ({shimmerProgress}) => {
  const sheenX = interpolate(shimmerProgress, [-1, 1], [-140, 480], CLAMP);

  const faceCommon: React.CSSProperties = {
    position: 'absolute',
    inset: 0,
    borderRadius: 18,
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
    WebkitBackfaceVisibility: 'hidden',
    boxShadow:
      '0 26px 56px rgba(19, 40, 92, 0.16), 0 2px 0 rgba(169, 189, 240, 0.75)',
    border: '1.5px solid rgba(255, 255, 255, 0.88)',
  };

  const sheenOverlay = (
    <div
      style={{
        position: 'absolute',
        top: -80,
        left: sheenX,
        width: 120,
        height: 440,
        transform: 'rotate(24deg)',
        background:
          'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.68) 50%, rgba(255,255,255,0) 100%)',
        pointerEvents: 'none',
      }}
    />
  );

  return (
    <div
      style={{
        width: 472,
        height: 294,
        position: 'relative',
        transformStyle: 'preserve-3d',
      }}
    >
      {/* Front Face: Three cheerful dolphins & Mingde Dolphin Bank */}
      <div style={{...faceCommon, transform: 'translateZ(1px)'}}>
        <Img
          src={staticFile('htb-front.png')}
          style={{width: '100%', height: '100%', objectFit: 'cover', display: 'block'}}
        />
        {sheenOverlay}
      </div>

      {/* Back Face: Real reverse engraving */}
      <div style={{...faceCommon, transform: 'rotateY(180deg) translateZ(1px)'}}>
        <Img
          src={staticFile('htb-back.png')}
          style={{width: '100%', height: '100%', objectFit: 'cover', display: 'block'}}
        />
        {sheenOverlay}
      </div>
    </div>
  );
};

export const Act1Overture: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame >= beat125(5, 1)) return null;

  const fContact = beat125(3, 1); // 96 (0:03.84)
  const fWave1 = beat125(3, 2); // 108 (0:04.32)
  const fWave2 = beat125(3, 3); // 120 (0:04.80)
  const fWave3 = beat125(3, 4); // 132 (0:05.28)
  const fReveal = beat125(4, 1); // 144 (0:05.76)
  const fTitle = beat125(4, 2); // 156 (0:06.24)
  const fSubDrop = beat125(4, 4); // 180 (0:07.20)

  // --- Phase A: Real double-sided banknote 8-beat airborne flip & sway (Frames 0..96) ---
  const beatFloat = frame / 12; // 0..8 beats
  const fallProgress = interpolate(frame, [0, fContact], [0, 1], CLAMP);
  const quarterBob = Math.sin(beatFloat * Math.PI * 2) * 4.5 * (1 - fallProgress * 0.55);
  const noteY =
    interpolate(fallProgress, [0, 0.78, 1], [215, 418, 476], CLAMP) + quarterBob;

  const swayEnvelope = interpolate(frame, [0, 16, 74, fContact], [0.45, 1, 0.82, 0], CLAMP);
  const swaySin = Math.sin(beatFloat * (Math.PI / 2));
  const noteX = 960 + swaySin * 130 * swayEnvelope;

  // Smooth 3D flip from Back Face (180deg) on Beats 1–2 to Front Face (0deg) on Beats 5–8
  const flipT = interpolate(frame, [20, 58], [0, 1], CLAMP);
  const flipEased =
    flipT < 0.5 ? 4 * flipT * flipT * flipT : 1 - Math.pow(-2 * flipT + 2, 3) / 2;
  const noteRotY =
    interpolate(flipEased, [0, 1], [180, 0]) + swaySin * -13 * swayEnvelope;

  const baseTilt = Math.cos(beatFloat * (Math.PI / 2)) * 10 * swayEnvelope;
  const contactTilt = interpolate(frame, [70, fContact], [0, 16], CLAMP);
  const noteRotZ = baseTilt + contactTilt;
  const noteRotX = 14 + Math.sin(beatFloat * Math.PI) * 6 * swayEnvelope;

  const noteOpacity = interpolate(frame, [0, 8, fContact, fContact + 10], [0, 1, 1, 0], CLAMP);
  const noteScale = interpolate(frame, [fContact, fContact + 10], [1, 0.88], CLAMP);

  // --- Phase B: Water touch ripples & 3-beat wave staircase (Frames 96..156) ---
  const rippleP = interpolate(frame, [fContact, fContact + 34], [0, 1], CLAMP);
  const showRipple = frame >= fContact && frame < fReveal + 6;

  const w1Enter = beatSpring(frame, fWave1, {leadFrames: 3, stiffness: 190, damping: 17});
  const w2Enter = beatSpring(frame, fWave2, {leadFrames: 3, stiffness: 190, damping: 17});
  const w3Enter = beatSpring(frame, fWave3, {leadFrames: 3, stiffness: 190, damping: 17});
  const settleP = beatSpring(frame, fReveal, {leadFrames: 2, stiffness: 150, damping: 19});

  const w1Top =
    interpolate(w1Enter, [0, 1], [1160, 620]) + interpolate(settleP, [0, 1], [0, 355]);
  const w2Top =
    interpolate(w2Enter, [0, 1], [1180, 320]) + interpolate(settleP, [0, 1], [0, 685]);
  const w3Top =
    interpolate(w3Enter, [0, 1], [1200, -90]) + interpolate(settleP, [0, 1], [0, 1125]);

  // --- Phase C: Official DolphinCloud Logo + Hero Title + Sub-drop lock (Frames 144..192) ---
  const logoSpring = beatSpring(frame, fReveal, {leadFrames: 2, stiffness: 220, damping: 16});
  const titleFirstSpring = beatSpring(frame, fTitle, {
    leadFrames: 2,
    stiffness: 240,
    damping: 17,
  });
  const titleSecondSpring = beatSpring(frame, fTitle + 4, {
    leadFrames: 2,
    stiffness: 240,
    damping: 16,
  });
  const subPulse = beatPulse(frame, fSubDrop, 1, 9);
  const heroLockScale = 1 + subPulse * 0.024;

  return (
    <AbsoluteFill
      style={{
        background:
          frame >= fReveal - 2
            ? `radial-gradient(circle at 50% 38%, #ffffff 0%, ${COLORS.surface} 76%)`
            : 'linear-gradient(180deg, #ffffff 0%, #f5f8ff 60%, #eaf1ff 100%)',
      }}
    >
      {/* Morning sunlight rays */}
      {frame < fReveal && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(122deg, rgba(255, 246, 214, 0.34) 0%, rgba(255,255,255,0) 46%, rgba(31, 95, 245, 0.05) 100%)',
            opacity: interpolate(frame, [fWave2, fReveal], [1, 0], CLAMP),
          }}
        />
      )}

      {/* Calm water horizon */}
      {frame < fWave2 + 8 && (
        <div
          style={{
            position: 'absolute',
            left: 260,
            right: 260,
            top: WATER_Y,
            height: 2,
            background: `linear-gradient(90deg, rgba(201,214,248,0) 0%, ${COLORS.cloud200} 50%, rgba(201,214,248,0) 100%)`,
            opacity: interpolate(frame, [0, 36, fContact, fWave2], [0, 0.65, 0.9, 0], CLAMP),
          }}
        />
      )}

      {/* Concentric water ripples on Bar 3 Beat 1 (frame 96) */}
      {showRipple && (
        <svg
          width="1920"
          height="1080"
          style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}
        >
          {[0, 0.18, 0.36].map((delay, idx) => {
            const p = interpolate(rippleP, [delay, 1], [0, 1], CLAMP);
            if (p <= 0) return null;
            const rx = interpolate(p, [0, 1], [24, 780 - idx * 120]);
            const ry = interpolate(p, [0, 1], [7, 160 - idx * 24]);
            const op = interpolate(p, [0, 0.15, 1], [0, 0.85, 0], CLAMP);
            return (
              <ellipse
                key={idx}
                cx={1145}
                cy={WATER_Y}
                rx={rx}
                ry={ry}
                fill="none"
                stroke={idx === 1 ? COLORS.sea : COLORS.dolphin}
                strokeWidth={idx === 0 ? 4 : 2.5}
                opacity={op}
              />
            );
          })}
        </svg>
      )}

      {/* Real double-sided Dolphin Banknote */}
      {noteOpacity > 0.01 && (
        <div
          style={{
            position: 'absolute',
            left: noteX - 236,
            top: noteY - 147,
            perspective: 1300,
            opacity: noteOpacity,
          }}
        >
          <div
            style={{
              transform: `scale(${noteScale}) rotateZ(${noteRotZ}deg) rotateX(${noteRotX}deg) rotateY(${noteRotY}deg)`,
              transformStyle: 'preserve-3d',
            }}
          >
            <RealDoubleSidedBanknote shimmerProgress={swaySin} />
          </div>
        </div>
      )}

      {/* Sub-drop radial ring on Bar 4 Beat 4 (frame 180) */}
      {frame >= fSubDrop - 1 && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 430,
            width: interpolate(frame, [fSubDrop, fSubDrop + 11], [220, 920], CLAMP),
            height: interpolate(frame, [fSubDrop, fSubDrop + 11], [220, 920], CLAMP),
            transform: 'translate(-50%, -50%)',
            borderRadius: '50%',
            border: `2.5px solid ${COLORS.cloud200}`,
            opacity: interpolate(
              frame,
              [fSubDrop, fSubDrop + 2, fSubDrop + 11],
              [0, 0.65, 0],
              CLAMP,
            ),
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Official DolphinCloud Logo + Hero Title */}
      {frame >= fReveal - 3 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            paddingBottom: 56,
            transform: `scale(${heroLockScale})`,
          }}
        >
          <div
            style={{
              padding: 28,
              opacity: interpolate(logoSpring, [0, 0.4, 1], [0, 1, 1], CLAMP),
              transform: `translateY(${interpolate(logoSpring, [0, 1], [54, 0])}px) scale(${interpolate(
                logoSpring,
                [0, 1],
                [0.78, 1],
              )})`,
            }}
          >
            <Img
              src={staticFile('logo.png')}
              style={{width: 248, height: 248, objectFit: 'contain', display: 'block'}}
            />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 8,
              fontSize: 98,
              fontWeight: 800,
              letterSpacing: '0.03em',
              lineHeight: 1.15,
              marginTop: 6,
            }}
          >
            <span
              style={{
                color: COLORS.ink,
                opacity:
                  frame >= fTitle - 2
                    ? interpolate(titleFirstSpring, [0, 0.45, 1], [0, 1, 1], CLAMP)
                    : 0,
                transform: `translateY(${interpolate(titleFirstSpring, [0, 1], [32, 0])}px)`,
                display: 'inline-block',
              }}
            >
              你好，
            </span>
            <span
              style={{
                color: COLORS.dolphin,
                opacity:
                  frame >= fTitle + 2
                    ? interpolate(titleSecondSpring, [0, 0.45, 1], [0, 1, 1], CLAMP)
                    : 0,
                transform: `translateY(${interpolate(titleSecondSpring, [0, 1], [32, 0])}px)`,
                display: 'inline-block',
              }}
            >
              海豚云。
            </span>
          </div>
        </div>
      )}

      {/* Three continuous ocean wave layers */}
      {frame >= fWave1 - 3 && (
        <svg
          width="1920"
          height="1080"
          style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}
        >
          <path d={buildWavePath(w1Top, 26, 640, frame * 5)} fill={COLORS.cloud200} />
          {frame >= fWave2 - 3 && (
            <path
              d={buildWavePath(w2Top, 30, 720, -frame * 6 + 180)}
              fill={COLORS.cloud300}
            />
          )}
          {frame >= fWave3 - 3 && (
            <path
              d={buildWavePath(w3Top, 32, 800, frame * 7 + 340)}
              fill={COLORS.cloud400}
            />
          )}
        </svg>
      )}
    </AbsoluteFill>
  );
};
