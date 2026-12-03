import assert from 'node:assert/strict';

const FPS = 25;
const FRAMES_PER_BEAT_125 = 12;
const FRAMES_PER_BAR_125 = 48;
const beat125 = (bar, beat = 1) =>
  Math.round((bar - 1) * FRAMES_PER_BAR_125 + (beat - 1) * FRAMES_PER_BEAT_125);

// Exact 125 BPM <-> 25 fps lock: 60 / 125 * 25 === 12.000000
assert.equal((60 / 125) * FPS, FRAMES_PER_BEAT_125);
assert.equal(beat125(1, 1), 0);
assert.equal(beat125(3, 1), 96); // 0:03.84 water contact
assert.equal(beat125(4, 1), 144); // 0:05.76 brand reveal
assert.equal(beat125(4, 4), 180); // 0:07.20 sub-drop
assert.equal(beat125(5, 1), 192); // 0:07.68 Bar 5 downbeat
assert.equal(beat125(6, 1), 240); // 0:09.60 Counter deposit
assert.equal(beat125(8, 1), 336); // 0:13.44 Counter withdraw
assert.equal(beat125(9, 1), 384); // 0:15.36 Counter exchange
assert.equal(beat125(10, 1), 432); // 0:17.28 Bar 10 title card
assert.equal(beat125(11, 1), 480); // 0:19.20 Multi-device sync
assert.equal(beat125(12, 1), 528); // 0:21.12 4-color tags (1 beat per color)
assert.equal(beat125(13, 1), 576); // 0:23.04 Passbook cover
assert.equal(beat125(13, 3), 600); // 0:24.00 Passbook unfold
assert.equal(beat125(14, 4), 660); // 0:26.40 Snare cut
assert.equal(beat125(15, 1), 672); // 0:26.88 Total Bars 1–14 duration

console.log('OK: All 14 bars (672 frames @ 25fps, 125 BPM) verified.');
