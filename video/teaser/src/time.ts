// The beat grid of docs/video/TEASER-SCRIPT.md: one song, 《Every Color》 at 125 BPM, every cut and action on a beat.
export const FPS = 60;
export const W = 3840;
export const H = 2160;
export const TOTAL = 6960; // 1:56.00

export const BEAT = (FPS * 60) / 125; // 28.8 frames, 0.48 s
// bar(n, b): bar n, beat b (b may be fractional), as a frame.
export const bar = (n: number, b = 1) => ((n - 1) * 4 + (b - 1)) * BEAT;
export const sec = (s: number) => s * FPS;
export const SILENCE = bar(51); // 1:36.00, the music stops for four bars
export const CHORUS = bar(55); // 1:43.68, the last chorus
export const FINAL_HIT = sec(113.42); // the song's final chord (its bar 120)
