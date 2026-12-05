# Builds public/audio/mix.wav (116.00 s) from 《Every Color》 (measured 125.1 BPM, first downbeat 2.072 s):
# bars 1–50 from that downbeat, eased to exactly 125 BPM so every bar of the film is 1.92 s; four bars of silence
# (1:36.00–1:43.68); then from 1:43.68 the song's last chorus, its bar 115 (220.777 s), to its final chord and the end of
# the recording, with a reverb tail that dies away by 1:56.00.
# Usage: python3 capture/music.py "<…/Every Color.m4a>"   (needs numpy)
import subprocess, sys, wave
import numpy as np
SR = 48000
SONG = sys.argv[1]
OUT = __file__.rsplit('/', 2)[0] + '/public/audio/mix.wav'
BAR = 4 * 60 / 125.1

def decode(start, dur, tempo=None):
    af = f'atrim=start={start}:duration={dur},asetpts=PTS-STARTPTS' + (f',atempo={tempo}' if tempo else '')
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', SONG, '-af', af, '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)

def fade(x, a, b):  # raised-cosine fades: in over a seconds, out over b seconds
    n = len(x); y = x.copy()
    if a: k = int(a * SR); y[:k] *= (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, k)))[:, None]
    if b: k = int(b * SR); y[n - k:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, k)))[:, None]
    return y

out = np.zeros((int(116.0 * SR), 2))
# Bars 1–50: 95.923 s of the song stretched (pitch kept) to 96.000 s.
a = decode(2.072, 50 * BAR, tempo=125 / 125.1)[:int(96.0 * SR)]
out[:len(a)] += fade(a, 0.01, 0.05)
# Bars 55–59 and the tail: from bar 115 of the song to the end of the recording.
start = 2.072 + 114 * BAR
c = decode(start, 13)
c = c[:np.max(np.nonzero(np.abs(c).max(1) > 1e-4)) + 1]  # to the last sound
# A soft hall on the last chord: noise with a 2.2 s exponential decay, fed only by the final second, so the abrupt end
# of the recording rings out instead of stopping.
rng = np.random.default_rng(3)
t = np.arange(int(2.6 * SR)) / SR
ir = rng.standard_normal((len(t), 2)) * np.exp(-t * 6.9 / 2.2)[:, None]
ir = np.stack([np.convolve(ir[:, ch], np.ones(6) / 6, 'same') for ch in range(2)], 1)  # a little darker than white
ir /= np.sqrt((ir ** 2).sum(0))
send = c.copy(); env = np.clip((np.arange(len(c)) / SR - (len(c) / SR - 1.4)) / 0.8, 0, 1); send *= env[:, None]
wet = np.stack([np.convolve(send[:, ch], ir[:, ch]) for ch in range(2)], 1) * 0.35
tail = wet.copy(); tail[:len(c)] += c
at = int(103.68 * SR)
tail = tail[:len(out) - at]
tail = fade(tail, 0.005, 0.0)
n = len(tail); k = int(0.5 * SR); tail[n - k:] *= np.linspace(1, 0, k)[:, None] ** 2  # silent by 1:56.00
out[at:at + n] += tail
out *= 10 ** (-2 / 20)
peak = np.abs(out).max()
if peak > 0.98: out *= 0.98 / peak
pcm = (np.clip(out, -1, 1) * 32767).astype(np.int16)
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print(OUT, f'{len(out) / SR:.2f}s, chorus from {start:.3f}s, recording ends at {103.68 + len(c) / SR:.2f}s, peak {peak:.2f}')
