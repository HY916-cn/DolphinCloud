// The beat grid of docs/video/TEASER-SCRIPT.md: one song, 《Every Color》 at 125 BPM, every cut and action on a beat.
export const FPS = 60;
export const W = 3840;
export const H = 2160;
export const TOTAL = 5940; // 1:39.00

export const BEAT = (FPS * 60) / 125; // 28.8 frames, 0.48 s
// bar(n, b): bar n, beat b (b may be fractional), as a frame.
export const bar = (n: number, b = 1) => ((n - 1) * 4 + (b - 1)) * BEAT;
export const sec = (s: number) => s * FPS;
export const DROP = bar(9); // 0:15.36, the chorus drop
export const DEEP = bar(43); // 1:20.64, the deep-ocean suspense
export const CHORUS = bar(46); // 1:26.40, the last chorus
export const END = bar(50); // 1:34.08, the credits
export const FINAL_HIT = sec(96.15); // the song's final chord (its bar 120)
