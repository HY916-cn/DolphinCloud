// The beat grid of the teaser: one song, 《Every Color》 at 125 BPM, every cut and action on a beat.
export const FPS = 60;
export const W = 3840;
export const H = 2160;

export const BEAT = (FPS * 60) / 125; // 28.8 frames, 0.48 s
// bar(n, b): bar n, beat b (b may be fractional), as a frame.
export const bar = (n: number, b = 1) => ((n - 1) * 4 + (b - 1)) * BEAT;
export const sec = (s: number) => s * FPS;
export const DROP = bar(9); // 0:15.36, the chorus drop
export const DEEP = bar(49); // 1:32.16, the deep-ocean suspense
export const CHORUS = bar(52); // 1:37.92, the last chorus
export const END = bar(56); // 1:45.60, the credits
export const FINAL_HIT = CHORUS + sec(9.75); // the song's final chord (its bar 120)
export const TOTAL = Math.round(END + sec(4.92)); // the tail rings out: 1:50.52
