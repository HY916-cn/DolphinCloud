// The beat grid of docs/video/TEASER-SCRIPT.md: every cut and action starts on a beat of these functions.
export const FPS = 60;
export const W = 3840;
export const H = 2160;
export const TOTAL = 7080; // 1:58.00

const BEAT_A = (FPS * 60) / 125; // 28.8 frames, 《Every Color》
const BEAT_B = (FPS * 60) / 111; // 32.43 frames, 《Keep Moving》
export const PART_B = 28 * 4 * BEAT_A; // 3225.6, 0:53.76
export const CHORUS = 6288; // 1:44.80

// bar a(n, b): bar n, beat b of chapters 1–3 (125 BPM).
export const a = (n: number, b = 1) => ((n - 1) * 4 + (b - 1)) * BEAT_A;
// bar k(n, b): bar n, beat b of chapter 4 (111 BPM).
export const k = (n: number, b = 1) => PART_B + ((n - 1) * 4 + (b - 1)) * BEAT_B;
// bar c(n, b): the chorus of chapter 6.
export const c = (n: number, b = 1) => CHORUS + ((n - 1) * 4 + (b - 1)) * BEAT_B;
export const sec = (s: number) => s * FPS;
export const beatA = BEAT_A;
export const beatB = BEAT_B;
export const BLACK = k(21); // the end of chapter 4: cut to black
