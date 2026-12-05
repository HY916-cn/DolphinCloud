# Synthesizes the teaser's few sound effects (no samples): tap, woodblock, chime, sub drop, air, paper, bell.
import numpy as np, sys, wave
SR = 48000
out = sys.argv[1]
def t(d): return np.arange(int(SR * d)) / SR
def env(x, a, d): n = np.arange(len(x)) / SR; return x * np.minimum(1, n / a) * np.exp(-n / d)
def write(name, x, peak_db):
    x = x / np.max(np.abs(x)) * 10 ** (peak_db / 20)
    s = np.repeat((x * 32767).astype(np.int16)[:, None], 2, 1)
    with wave.open(f'{out}/{name}.wav', 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(s.tobytes())
rng = np.random.default_rng(7)
def lp(x, a): # one-pole low pass
    y = np.zeros_like(x); acc = 0
    for i, v in enumerate(x): acc += a * (v - acc); y[i] = acc
    return y
x = t(0.12)
tap = env(np.sin(2 * np.pi * 170 * x), 0.001, 0.028) + 0.35 * env(np.sin(2 * np.pi * 820 * x), 0.0005, 0.012) + 0.25 * env(lp(rng.standard_normal(len(x)), 0.3), 0.0003, 0.004)
write('tap', tap, -14)
def block(f, d=0.16): x = t(d); return env(np.sin(2*np.pi*f*x) + 0.4*np.sin(2*np.pi*f*2.76*x), 0.001, 0.045)
wb = np.zeros(int(SR * 0.32)); b1 = block(392); b2 = block(330); wb[:len(b1)] += b1; o = int(SR * 0.1); wb[o:o+len(b2)] += b2
write('woodblock', wb, -14)
def bellnote(f, d, decay): x = t(d); return env(np.sin(2*np.pi*f*x) + 0.25*np.sin(2*np.pi*f*2.01*x) + 0.08*np.sin(2*np.pi*f*3.0*x), 0.003, decay)
ch = np.zeros(int(SR * 1.0)); n1 = bellnote(1318.5, 0.9, 0.28); n2 = bellnote(1975.5, 0.9, 0.32); ch[:len(n1)] += n1; o = int(SR*0.085); ch[o:o+len(n2)] += n2[:len(ch)-o]
write('chime', ch, -14)
x = t(1.1); f = 90 * np.exp(-x * 1.4) + 30; ph = 2*np.pi*np.cumsum(f)/SR
write('subdrop', env(np.sin(ph), 0.01, 0.45), -12)
x = t(0.9); n = rng.standard_normal(len(x)); n = lp(n, 0.08) - lp(n, 0.01); sw = np.sin(np.pi * np.clip(x / 0.9, 0, 1)) ** 2
write('air', n * sw, -18)
x = t(0.45); n = rng.standard_normal(len(x)); n = n - lp(n, 0.25); grain = (rng.random(len(x)) < 0.004).astype(float); gl = lp(grain * 6, 0.5)
pa = (lp(n, 0.6) * 0.6 + gl) * np.sin(np.pi * np.clip(x / 0.42, 0, 1)) ** 1.5
write('paper', pa, -16)
x = t(3.0); bell = env(np.sin(2*np.pi*1760*x) + 0.4*np.sin(2*np.pi*1760*2.76*x)*np.exp(-x*3) + 0.2*np.sin(2*np.pi*1760*5.4*x)*np.exp(-x*6), 0.002, 0.9)
write('bell', bell, -12)
