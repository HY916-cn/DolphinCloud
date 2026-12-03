import {interpolate, spring} from 'remotion';

export const FPS = 25;
export const BPM_125 = 125;
export const FRAMES_PER_BEAT_125 = 12; // 60 / 125 * 25 = 12.0 exact
export const FRAMES_PER_BAR_125 = 48; // 4 * 12 = 48 exact
export const BARS_1_TO_14_FRAMES = 14 * FRAMES_PER_BAR_125; // 672 frames = 26.88s

/**
 * Convert 1-indexed (bar, beat) at 125 BPM (4/4) into an exact 25fps frame index.
 * Example: beat125(1, 1) -> 0, beat125(3, 2) -> 108, beat125(5, 1) -> 192.
 */
export function beat125(bar: number, beat = 1): number {
  return Math.round((bar - 1) * FRAMES_PER_BAR_125 + (beat - 1) * FRAMES_PER_BEAT_125);
}

export const CLAMP = {
  extrapolateLeft: 'clamp',
  extrapolateRight: 'clamp',
} as const;

/**
 * Beat-locked spring that launches `leadFrames` early so visual impact lands
 * right on `hitFrame` instead of lagging behind the drum transient.
 */
export function beatSpring(
  frame: number,
  hitFrame: number,
  options?: {
    leadFrames?: number;
    damping?: number;
    stiffness?: number;
    mass?: number;
  },
): number {
  const lead = options?.leadFrames ?? 3;
  return spring({
    frame: frame - (hitFrame - lead),
    fps: FPS,
    config: {
      damping: options?.damping ?? 15,
      stiffness: options?.stiffness ?? 210,
      mass: options?.mass ?? 0.75,
    },
  });
}

/**
 * Crisp accent pulse peaking at 1.0 on `hitFrame` and decaying smoothly.
 */
export function beatPulse(
  frame: number,
  hitFrame: number,
  attackFrames = 2,
  decayFrames = 8,
): number {
  const dt = frame - hitFrame;
  if (dt < -attackFrames || dt > decayFrames) return 0;
  if (dt <= 0) {
    return interpolate(dt, [-attackFrames, 0], [0, 1], CLAMP);
  }
  const t = dt / decayFrames;
  return (1 - t) * (1 - t);
}

/**
 * Tactile thick-bottom button press: anticipates slightly, bottoms out on `hitFrame`,
 * rebounds on `hitFrame + 4..10`.
 */
export function buttonPressDepth(frame: number, hitFrame: number): number {
  const dt = frame - hitFrame;
  if (dt < -2 || dt > 10) return 0;
  if (dt <= 0) return interpolate(dt, [-2, 0], [0, 1], CLAMP);
  if (dt <= 2) return 1;
  return interpolate(dt, [2, 6, 10], [1, -0.12, 0], CLAMP);
}
