# Builds public/audio/mix.wav (110.52 s) from 《Every Color》 (measured 125.1 BPM, first downbeat 2.072 s), eased to
# exactly 125 BPM so every bar of the film is 1.92 s:
# - film bars 1–48 (0:00.00–1:32.16) are the song's bars 9–56, so film bar 9 (0:15.36) lands on the chorus drop. The
#   music swells in over the first bar while a low-pass opens over the first two, instead of starting at full level.
# - bar 48 (1:30.24–1:32.16) sweeps a low-pass from 18 kHz to 350 Hz into a long reverb; that wash holds the three
#   suspense bars (49–51) at about −26 dBFS, and a reversed swell of the chorus rises into bar 52.
# - from bar 52 (1:37.92) the song's last chorus, its bar 115 (220.777 s), to its final chord (about 1:47.67) and the
#   end of the recording, with a reverb tail that dies away by 1:50.52.
# Usage: python3 capture/music.py "<…/Every Color.m4a>"   (needs numpy)
import subprocess, sys, wave
import numpy as np
SR = 48000
SONG = sys.argv[1]
OUT = __file__.rsplit('/', 2)[0] + '/public/audio/mix.wav'
BAR = 4 * 60 / 125.1          # one bar of the song
FBAR = 1.92                   # one bar of the film
TEMPO = 125 / 125.1
DRY = 48                      # film bars 1–48 are the song's bars 9–56
TOTAL = (DRY + 3) * FBAR + 12.6
rng = np.random.default_rng(3)

def decode(start, dur):
    af = f'atrim=start={start}:duration={dur},asetpts=PTS-STARTPTS,atempo={TEMPO}'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', SONG, '-af', af, '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)

def lowpass(x, cutoff):
    """Two cascaded 12 dB/oct state-variable low-passes (Q 0.707) with a per-sample cutoff in Hz."""
    g = np.tan(np.pi * np.clip(cutoff, 20, SR * 0.45) / SR)
    k = np.sqrt(2)
    a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2
    y = x.copy()
    for _ in range(2):
        for ch in range(y.shape[1]):
            v = y[:, ch]; out = np.empty_like(v); s1 = s2 = 0.0
            for i in range(len(v)):
                v3 = v[i] - s2
                v1 = a1[i] * s1 + a2[i] * v3
                v2 = s2 + a2[i] * s1 + a3[i] * v3
                s1 = 2 * v1 - s1; s2 = 2 * v2 - s2
                out[i] = v2
            y[:, ch] = out
    return y

def sweep(n, f0, f1, ease):
    """Cutoff from f0 to f1 Hz over n samples, even in pitch, along `ease` (0→1)."""
    p = ease(np.linspace(0, 1, n))
    return f0 * (f1 / f0) ** p

def smooth(p): return p * p * (3 - 2 * p)
def bell(p): return 0.5 - 0.5 * np.cos(np.pi * p)

def hall(seconds, rt60, dark=6):
    """A stereo reverb impulse: decorrelated noise with an exponential decay (rt60 seconds to −60 dB), a little dark."""
    t = np.arange(int(seconds * SR)) / SR
    ir = rng.standard_normal((len(t), 2)) * np.exp(-t * 6.9 / rt60)[:, None]
    ir = np.stack([np.convolve(ir[:, ch], np.ones(dark) / dark, 'same') for ch in range(2)], 1)
    return ir / np.sqrt((ir ** 2).sum(0))

def conv(x, ir):
    n = len(x) + len(ir) - 1; m = 1 << (n - 1).bit_length()
    return np.stack([np.fft.irfft(np.fft.rfft(x[:, ch], m) * np.fft.rfft(ir[:, ch], m), m)[:n] for ch in range(2)], 1)

def rms_db(x): return 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-12)

S = lambda s: int(round(s * SR))
out = np.zeros((S(TOTAL), 2))

# ── Bars 1–42: the song's bars 9–50 ─────────────────────────────────────────────────────────────
a = decode(2.072 + 8 * BAR, DRY * BAR + 0.5)[:S(DRY * FBAR)]
# The opening: the level rises over the first bar and a low-pass opens from 600 Hz over the first two.
n = S(FBAR); a[:n] *= (smooth(np.linspace(0, 1, n)) ** 1.6)[:, None]
n = S(2 * FBAR); a[:n] = lowpass(a[:n], sweep(n, 600, 18000, bell))
# Bar 42: the low-pass sweeps down to 350 Hz and the level eases off a little.
s42 = S((DRY - 1) * FBAR); n = len(a) - s42
a[s42:] = lowpass(a[s42:], sweep(n, 18000, 350, bell)) * (1 - 0.3 * bell(np.linspace(0, 1, n)))[:, None]
k = S(0.12); a[-k:] *= np.linspace(1, 0, k)[:, None] ** 2
out[:len(a)] += a

# ── Bars 43–45: the reverb wash of bar 42 holds the suspense ───────────────────────────────────
# The send grows through bar 42 into a near-endless hall (rt60 24 s), so the wash barely fades; its level is then held.
send = a[s42 - S(FBAR):] * np.linspace(0, 1, len(a) - s42 + S(FBAR))[:, None] ** 2
send = lowpass(send, np.full(len(send), 2200.0))
wash = conv(send, hall(10, 24, dark=12))
w0 = s42 - S(FBAR)
wash = wash[:S((DRY + 3) * FBAR) + S(1.2) - w0]
bed_from, bed_to = S(DRY * FBAR) - w0, S((DRY + 3) * FBAR - FBAR / 4) - w0
# Held level: the wash's slow decay is evened out from the start of bar 43 with a smooth gain, then set to −26 dBFS.
lvl = np.sqrt(np.convolve((wash ** 2).mean(1), np.ones(S(0.5)) / S(0.5), 'same')) + 1e-9
gain = np.ones(len(wash)); ref = lvl[bed_from]
gain[bed_from:] = np.minimum(ref / lvl[bed_from:], 4.0)
wash *= gain[:, None]
wash *= 10 ** ((-26 - rms_db(wash[bed_from:bed_to])) / 20)
# Into the wash from the sweep, held, then gone under the chorus.
env = np.ones(len(wash))
i0 = S((DRY - 1) * FBAR) - w0; env[:i0] = 0; env[i0:bed_from] = bell(np.linspace(0, 1, bed_from - i0))
o0 = S((DRY + 3) * FBAR) - w0; o1 = len(wash); env[o0:o1] = 1 - bell(np.linspace(0, 1, o1 - o0))
out[w0:w0 + len(wash)] += wash * env[:, None]

# ── Bar 45, beat 4: a reversed swell of the chorus's first hit rises into bar 46 ───────────────
c = decode(2.072 + 114 * BAR, 13)
c = c[:np.max(np.nonzero(np.abs(c).max(1) > 1e-4)) + 1]  # to the last sound
hit = c[:S(0.6)] * np.linspace(1, 0, S(0.6))[:, None]
swell = conv(hit, hall(2.4, 1.8))[::-1]
swell = swell[-S(1.1):] * smooth(np.linspace(0, 1, S(1.1)))[:, None] ** 2
swell *= 10 ** ((-16 - rms_db(swell[-S(0.24):])) / 20)
at = S((DRY + 3) * FBAR) - len(swell)
out[at:at + len(swell)] += swell

# ── Bars 46–50 and the tail: the last chorus to the end of the recording ───────────────────────
# A soft hall on the last chord, fed only by the final second, so the abrupt end of the recording rings out.
send = c * np.clip((np.arange(len(c)) / SR - (len(c) / SR - 1.4)) / 0.8, 0, 1)[:, None]
tail = conv(send, hall(2.6, 2.2)) * 0.35
tail[:len(c)] += c
at = S((DRY + 3) * FBAR)
tail = tail[:len(out) - at]
k = S(0.004); tail[:k] *= np.linspace(0, 1, k)[:, None]
n = len(tail); k = S(0.9); tail[n - k:] *= np.linspace(1, 0, k)[:, None] ** 2  # silent at 1:39.00
out[at:at + n] += tail

out *= 10 ** (-2 / 20)
peak = np.abs(out).max()
if peak > 0.98: out *= 0.98 / peak
pcm = (np.clip(out, -1, 1) * 32767).astype(np.int16)
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print(OUT, f'{len(out) / SR:.2f}s, recording ends at {(DRY + 3) * FBAR + len(c) / SR:.2f}s, peak {peak:.2f}')
