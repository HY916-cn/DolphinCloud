// The teaser of docs/video/TEASER-SCRIPT.md. Every screen in a device is a recording of the real Dolphin Cloud
// (capture/scenes.mjs); timings come from the beat grid in time.ts.
import React from 'react';
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { a, BLACK, beatB, c, CHORUS, FPS, H, k, sec, TOTAL, W } from './time';
import {
  anchored, C, Device, deviceSize, EASE_BELL, EASE_IN, EASE_OUT, EASE_SOFT, FONT, Key, Logo, markT, meta, ramp, Reveal,
  Seg, settle, frameOf, Settle, TitleCard, titleText, useCamera, Waves,
} from './ui';

const CX = W / 2, CY = H / 2;
type Kind = 'ipad' | 'phone' | 'display';

// A device centred on (x, y), entering with M2 at `enter`; `cam` keys are given in screen fractions (0–1).
const Stage: React.FC<{
  kind: Kind; segs: Seg[]; width: number; enter?: number; x?: number; y?: number;
  cam?: { at: number; s: number; nx: number; ny: number; dur?: number }[]; style?: React.CSSProperties;
}> = ({ kind, segs, width, enter, x = CX, y = CY, cam = [], style }) => {
  const { sw, sh, ow, oh } = deviceSize(kind, segs[0].clip, width);
  const left = x - ow / 2, top = y - oh / 2;
  const sx = x - sw / 2, sy = y - sh / 2;
  const keys: Key[] = [{ at: 0, s: 1, px: x, py: y }, ...cam.map((q) => ({ at: q.at, s: q.s, px: sx + q.nx * sw, py: sy + q.ny * sh, dur: q.dur }))];
  const transform = useCamera(keys);
  const f = useCurrentFrame();
  const p = enter === undefined ? 1 : settle(f, enter);
  return (
    <AbsoluteFill style={{ transformOrigin: '0 0', transform, ...style }}>
      <div style={{ position: 'absolute', left, top, width: ow, height: oh, opacity: p, transform: `scale(${0.96 + 0.04 * p})` }}>
        <Device kind={kind} segs={segs} width={width} style={{ left: 0, top: 0 }} />
      </div>
    </AbsoluteFill>
  );
};

// The tap's place on the screen, as a camera focus.
const tapAt = (clip: string, label: string) => {
  const m = meta(clip).marks.find((x) => x.label === label)!;
  return { nx: m.x!, ny: m.y! };
};

const Title: React.FC<{ at: number; end: number; second: number; a: string; b: string }> = (p) => (
  <Span from={p.at} to={p.end}><TitleCard a={p.a} b={p.b} at={p.at} second={p.second} end={p.end} /></Span>
);

// A span of absolute frames [from, to): children use absolute frame numbers (the Sequence offset is undone).
const Span: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => (
  <Sequence from={Math.round(from)} durationInFrames={Math.round(to) - Math.round(from)}>
    <Undo by={Math.round(from)}>{children}</Undo>
  </Sequence>
);
const Undo: React.FC<{ by: number; children: React.ReactNode }> = ({ by, children }) => (
  <Sequence from={-by} layout="none">{children}</Sequence>
);

// ── Chapter 1: prologue ────────────────────────────────────────────────────────────────────────
const Prologue: React.FC = () => {
  const f = useCurrentFrame();
  const up = ramp(f, a(3), 27); // the icon makes room for the title
  const out = ramp(f, a(5) - 14, 14, EASE_IN);
  const sink = ramp(f, a(5) - 20, 20, EASE_IN);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `translateY(${sink * 420}px)` }}><Waves starts={[0, 8, 16]} dur={48} /></AbsoluteFill>
      <AbsoluteFill style={{ opacity: 1 - out, filter: `blur(${out * 12}px)` }}>
        <div style={{ position: 'absolute', left: CX - 230, top: CY - 230 - up * 230 }}>
          <Settle at={a(2)}><Logo size={460} /></Settle>
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, top: CY + 120, display: 'flex', justifyContent: 'center', gap: 8 }}>
          <Reveal at={a(3)}><span style={titleText(C.ink, 200)}>你好，</span></Reveal>
          <Reveal at={a(3, 3)}><span style={titleText(C.brand, 200)}>海豚云。</span></Reveal>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ── Chapter 2: the counter (iPad) ──────────────────────────────────────────────────────────────
const IPAD = 2560;
const counterSegs: Seg[] = [
  anchored('deposit', 'confirm', a(7), a(6), a(8), 1.25),
  anchored('withdraw', 'over', a(9), a(8), a(10)),
  anchored('exchange', 'confirm', a(11), a(10), a(12), 1.2),
  { clip: 'reverse', from: a(12), to: a(13), t0: 0.6, still: true },
  anchored('reverse', 'reverse', a(13) + 4, a(13), a(14), 1.3),
  { clip: 'offline', from: a(14), to: a(14, 3), t0: markT('offline', 'offline') - 0.08 },
  anchored('offline', 'upload', a(14, 3) + 6, a(14, 3), a(15)),
  anchored('settle', 'done', a(16, 2), a(15), a(17)),
];
const counterCam = [
  { at: a(8), s: 1.22, nx: 0.3, ny: 0.62 },
  { at: a(10), s: 1, nx: 0.5, ny: 0.5 },
  { at: a(10, 2), s: 1.2, ...tapAt('exchange', 'tile') },
  { at: a(11, 3), s: 1, nx: 0.5, ny: 0.5 },
  { at: a(12), s: 1.28, nx: 0.86, ny: 0.45 },
  { at: a(14), s: 1, nx: 0.5, ny: 0.5, dur: 1 },
  { at: a(15, 3), s: 1.15, nx: 0.3, ny: 0.75 },
];

const ANON = anchored('anon', 'switch', a(21, 3), a(21), a(22));
const BOOK = anchored('book', 'open', a(22, 3), a(22), a(24), 1.25);
const TERM = anchored('term', 'w48', k(4, 4), k(4), k(6), 1.2);
const LOAN = anchored('loan', 'confirm', k(9, 2), k(9), k(11));
// A navigation in two cuts: up to the moment the next page starts loading, then on from the moment it has loaded,
// so the wait of the test container's network never shows.
const skipLoad = (clip: string, from: number, to: number, t0: number, rate: number, leave: number, loaded: number): Seg[] => {
  const cut = from + ((leave - t0) / rate) * FPS;
  return [{ clip, from, to: cut, t0, rate }, { clip, from: cut, to, t0: loaded, rate }];
};
const ROLES: Seg[] = [
  ...skipLoad('role-pres', k(12), k(12, 4), 1.0, 1.2, markT('role-pres', 'landed'), 2.75),
  ...skipLoad('role-admin', k(12, 4), k(13, 3), 1.3, 1.2, markT('role-admin', 'landed'), 2.75),
  ...skipLoad('role-acc', k(13, 3), k(14), 1.45, 1.2, markT('role-acc', 'landed'), 2.72),
];
const CURRENCY = anchored('currency', 'landed', k(15, 3), k(15), k(16));
const EXPORT = anchored('export', 'export', k(18, 3) + 8, k(18, 3), k(19));

// The few sounds, each on the frame its cause appears (TEASER-SCRIPT.md §二.2).
const [DEP, WD, EX, , REV, , OFF, SET] = counterSegs;
const sounds: [string, number, number?][] = [
  ['air', 0], ['subdrop', a(4, 4)],
  ['tap', frameOf(DEP, 'confirm')], ['chime', frameOf(DEP, 'done') + 6],
  ['woodblock', frameOf(WD, 'over')],
  ['tap', frameOf(EX, 'confirm')], ['chime', frameOf(EX, 'done') + 6],
  ['tap', frameOf(REV, 'reverse')], ['tap', frameOf(OFF, 'upload')], ['chime', frameOf(SET, 'done') + 4],
  ['tap', frameOf(ANON, 'switch')], ['paper', frameOf(BOOK, 'opened') - 6],
  ['tap', frameOf(TERM, 'w48')], ['tap', frameOf(LOAN, 'confirm')],
  ['air', frameOf(ROLES[0], 'confirm')], ['air', frameOf(ROLES[2], 'confirm')], ['air', frameOf(ROLES[4], 'confirm')],
  ['chime', frameOf(CURRENCY, 'landed') + 6], ['tap', frameOf(EXPORT, 'export')],
  ['bell', sec(98.96) + 96, 0.35], ['air', c(1)], ['bell', 6933, 1],
];
const Sounds: React.FC = () => (
  <>{sounds.map(([name, at, volume], i) => (
    <Sequence key={i} from={Math.round(at)} layout="none"><Audio src={staticFile(`sfx/${name}.wav`)} volume={volume ?? 1} /></Sequence>
  ))}</>
);

// ── Chapter 3: account, passbook, public tools ─────────────────────────────────────────────────
const PHONE = 820;
const ThreeDevices: React.FC = () => {
  const f = useCurrentFrame();
  const push = ramp(f, a(19), 36, EASE_SOFT);
  const back = { opacity: 1 - push * 0.65, filter: `blur(${push * 14}px)`, transform: `scale(${1 - push * 0.06})`, transformOrigin: '50% 50%' };
  const lerp = (x: number, y: number) => x + (y - x) * push;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={back}>
        <Stage kind="display" width={1900} x={1760} y={880} enter={a(18)} segs={[{ clip: 'home-desktop', from: a(18), to: a(20), t0: 1.6 }]} />
      </AbsoluteFill>
      <AbsoluteFill style={back}>
        <Stage kind="ipad" width={1240} x={2860} y={1340} enter={a(18) + 4} segs={[{ clip: 'home-ipad', from: a(18), to: a(20), t0: 1.6 }]} />
      </AbsoluteFill>
      <AbsoluteFill style={{ transformOrigin: '0 0', transform: `translate(${lerp(980, CX)}px, ${lerp(1260, CY)}px) scale(${lerp(0.66, 1)}) translate(${-CX}px, ${-CY}px)` }}>
        <Stage kind="phone" width={PHONE} enter={a(18) + 8} segs={[anchored('home-phone', 'scroll', a(19), a(18), a(20))]} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ── The suspense card (chapter 5) ──────────────────────────────────────────────────────────────
const Suspense: React.FC = () => {
  const f = useCurrentFrame();
  const draw = ramp(f, sec(98.96), 96, EASE_BELL);
  const closed = sec(98.96) + 96;
  const gone = ramp(f, sec(101.8) - 18, 18, EASE_IN);
  const w = 900, h = 1180, r = 96, len = 2 * (w + h - 4 * r) + 2 * Math.PI * r;
  const q = settle(f, closed);
  const textOut = ramp(f, CHORUS - 18, 18, EASE_IN);
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <AbsoluteFill style={{ opacity: 1 - gone, filter: `blur(${gone * 16}px)` }}>
        <svg width={W} height={H} style={{ position: 'absolute' }}>
          <defs><filter id="glow"><feGaussianBlur stdDeviation="14" /></filter></defs>
          {[{ filter: 'url(#glow)', o: 0.9 }, { o: 1 }].map((s, i) => (
            <rect key={i} x={CX - w / 2} y={CY - h / 2} width={w} height={h} rx={r} fill="none" stroke={C.brand} strokeWidth={10}
              strokeDasharray={len} strokeDashoffset={len * (1 - draw)} filter={s.filter} opacity={s.o} />
          ))}
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ ...titleText('#fff', 520), fontWeight: 700, opacity: q, transform: `scale(${0.96 + 0.04 * q})` }}>?</div>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 24, opacity: 1 - textOut, filter: `blur(${textOut * 12}px)` }}>
        <Reveal at={sec(101.8)}><div style={titleText('#fff')}>还有一个功能，</div></Reveal>
        <Reveal at={sec(101.8) + 48}><div style={titleText('#5b8cff')}>即将揭晓。</div></Reveal>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ── Chapter 4, bars 19–20: the back office, tile by tile ───────────────────────────────────────
const tiles = [
  ['st-import', '批量开户'], ['st-terms', '学期结转'], ['st-audit', '操作日志'],
  ['st-reports', '经营报表'], ['st-students', '学生名册'], ['st-rates', '利率锚点'],
] as const;
const Bento: React.FC = () => {
  const f = useCurrentFrame();
  const tw = 1060, th = 700, gap = 64, labelH = 120;
  const gw = tw * 3 + gap * 2, gh = (th + labelH) * 2 + gap;
  const ox = CX - gw / 2, oy = CY - gh / 2 + 20;
  const pull = ramp(f, k(19), 2 * beatB, EASE_SOFT);
  const s = 2.3 + (1 - 2.3) * pull;
  const fx = ox + tw / 2, fy = oy + th / 2; // the first tile
  const px = fx + (CX - fx) * pull, py = fy + (CY - fy) * pull;
  const speed = Math.abs(ramp(f + 1, k(19), 2 * beatB, EASE_SOFT) - pull) * 60;
  const lit = [k(19), k(19, 3), k(19, 4), k(20), k(20, 2), k(20, 3)];
  return (
    <AbsoluteFill style={{ transformOrigin: '0 0', transform: `translate(${CX - px * s}px, ${CY - py * s}px) scale(${s})`, filter: `blur(${Math.min(3, speed * 1.5)}px)` }}>
      {tiles.map(([clip, label], i) => {
        const x = ox + (i % 3) * (tw + gap), y = oy + Math.floor(i / 3) * (th + labelH + gap);
        const on = ramp(f, lit[i], 27);
        return (
          <div key={clip} style={{ position: 'absolute', left: x, top: y, width: tw }}>
            <div style={{
              width: tw, height: th, borderRadius: 40, overflow: 'hidden', background: C.raised, opacity: 0.4 + 0.6 * on,
              boxShadow: `0 24px 80px rgba(19,40,92,${0.08 + 0.12 * on})`, border: `3px solid ${on > 0.5 ? C.cloud200 : C.cloud100}`,
            }}>
              <Img src={staticFile(`clips/${clip}.png`)} style={{ width: (tw / 1190) * 1440, height: (tw / 1190) * 900, marginLeft: -(tw / 1190) * 250, display: 'block' }} />
            </div>
            <Reveal at={lit[i]} dy={24}><div style={{ ...titleText(C.ink, 64), fontWeight: 700, textAlign: 'center', marginTop: 32 }}>{label}</div></Reveal>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ── Chapter 6: the date ────────────────────────────────────────────────────────────────────────
const Finale: React.FC = () => {
  const f = useCurrentFrame();
  const lift = ramp(f, c(3), 36, EASE_SOFT);
  const y0 = CY - 360 - lift * 300;
  return (
    <AbsoluteFill>
      <Waves starts={[c(1), c(1, 2), c(1, 3)]} dur={40} scale={8} />
      <div style={{ position: 'absolute', left: CX - 200, top: y0 - 200 }}><Settle at={c(1, 4)}><Logo size={400} /></Settle></div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: y0 + 260, display: 'flex', justifyContent: 'center' }}>
        <Reveal at={c(2)}><span style={titleText(C.ink, 150)}>你好，<span style={{ color: C.brand }}>海豚云。</span></span></Reveal>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: y0 + 500, display: 'flex', justifyContent: 'center' }}>
        <Settle at={c(3)}><span style={titleText(C.brand, 300)}>12月21日</span></Settle>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: y0 + 880, display: 'flex', justifyContent: 'center' }}>
        <Reveal at={c(4)}><span style={{ ...titleText(C.ink, 96), fontWeight: 700 }}>冬季发布会 · 正式上线</span></Reveal>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 520, display: 'flex', justifyContent: 'center' }}>
        <Reveal at={c(5)}><span style={{ fontFamily: FONT, fontWeight: 600, fontSize: 60, letterSpacing: '0.02em', color: C.inkSoft }}>海豚云 · 明德学校海豚银行</span></Reveal>
      </div>
    </AbsoluteFill>
  );
};

export const Teaser: React.FC = () => {
  const f = useCurrentFrame();
  const boardOut = ramp(f, a(26) - 6, 24, EASE_OUT);
  return (
    <AbsoluteFill style={{ background: C.surface, fontFamily: FONT }}>
      <Audio src={staticFile('audio/mix.wav')} />
      <Sounds />
      <Span from={0} to={a(5)}><Prologue /></Span>

      <Title at={a(5)} second={a(5, 3)} end={a(6)} a="柜台办理，" b="快得漂亮。" />
      <Span from={a(6)} to={a(17)}><Stage kind="ipad" width={IPAD} enter={a(6)} segs={counterSegs} cam={counterCam} /></Span>

      <Title at={a(17)} second={a(17, 3)} end={a(18)} a="你的账户，" b="随时在线。" />
      <Span from={a(18)} to={a(20)}><ThreeDevices /></Span>
      <Span from={a(20)} to={a(21)}><Stage kind="phone" width={PHONE} segs={[{ clip: 'ranking', from: a(20), to: a(21), t0: 1.2 }]} /></Span>
      <Span from={a(21)} to={a(22)}>
        <Stage kind="display" width={2800} segs={[ANON]} cam={[{ at: a(21), s: 1.6, ...tapAt('anon', 'switch'), dur: 40 }]} />
      </Span>
      <Span from={a(22)} to={a(24)}><Stage kind="ipad" width={IPAD} enter={a(22)} segs={[BOOK]} /></Span>

      <Title at={a(24)} second={a(24, 3)} end={a(25)} a="不用登录，" b="抬手即用。" />
      <Span from={a(25)} to={a(27)}>
        <AbsoluteFill style={{ opacity: 1 - boardOut, filter: `blur(${boardOut * 20}px)` }}>
          <Stage kind="display" width={3000} enter={a(25)} segs={[{ clip: 'board', from: a(25), to: a(27), t0: 0.3 }]} cam={[{ at: a(25, 2), s: 1.22, nx: 0.32, ny: 0.55 }]} />
        </AbsoluteFill>
        <AbsoluteFill style={{ opacity: boardOut, transform: `scale(${0.95 + 0.05 * boardOut})` }}>
          <Stage kind="display" width={3000} segs={[{ clip: 'clock', from: a(26), to: a(27), t0: 0.3 }]} />
        </AbsoluteFill>
      </Span>
      <Span from={a(27)} to={a(29)}>
        <Stage kind="display" width={2800} enter={a(27)} segs={[
          anchored('transfer-send', 'code', a(27, 3), a(27), a(28)),
          anchored('transfer-get', 'typed', a(28, 3), a(28), a(29)),
        ]} />
      </Span>

      <Title at={k(1)} second={k(1, 3)} end={k(2)} a="存进来的钱，" b="会自己生长。" />
      <Span from={k(2)} to={k(3)}><Stage kind="phone" width={PHONE} enter={k(2)} segs={[{ clip: 'interest', from: k(2), to: k(3), t0: 1.32 }]} /></Span>
      <Span from={k(3)} to={k(4)}>
        <Stage kind="display" width={2800} segs={[anchored('rates', 'scroll', k(3, 2), k(3), k(4))]} cam={[{ at: k(3, 3), s: 1.3, nx: 0.8, ny: 0.45 }]} />
      </Span>
      <Span from={k(4)} to={k(6)}>
        <Stage kind="ipad" width={IPAD} enter={k(4)} segs={[TERM]}
          cam={[{ at: k(4), s: 1.3, ...tapAt('term', 'w12') }, { at: k(5, 2), s: 1, nx: 0.5, ny: 0.5 }]} />
      </Span>

      <Title at={k(6)} second={k(6, 3)} end={k(7)} a="守信有分，" b="借钱有数。" />
      <Span from={k(7)} to={k(9)}>
        <Stage kind="phone" width={PHONE} enter={k(7)} segs={[{ clip: 'credit', from: k(7), to: k(9), t0: 1.15 }]}
          cam={[{ at: k(7, 2), s: 1.18, nx: 0.5, ny: 0.22 }, { at: k(8), s: 1.18, nx: 0.5, ny: 0.62 }]} />
      </Span>
      <Span from={k(9)} to={k(11)}><Stage kind="ipad" width={IPAD} enter={k(9)} segs={[LOAN]} /></Span>

      <Title at={k(11)} second={k(11, 3)} end={k(12)} a="各司其职，" b="账账相符。" />
      <Span from={k(12)} to={k(14)}>
        <Stage kind="ipad" width={IPAD} enter={k(12)} segs={[
          ...ROLES,
        ]} />
      </Span>
      <Span from={k(14)} to={k(16)}>
        <Stage kind="display" width={2800} enter={k(14)} segs={[
          { clip: 'dashboard', from: k(14), to: k(15), t0: 1.15 },
          CURRENCY,
        ]} cam={[{ at: k(15, 3) + 20, s: 1.35, nx: 0.3, ny: 0.14 }]} />
      </Span>

      <Title at={k(16)} second={k(16, 3)} end={k(17)} a="看得见的秩序，" b="看不见的守护。" />
      <Span from={k(17)} to={k(19)}>
        <Stage kind="display" width={2800} enter={k(17)} segs={[
          ...skipLoad('alerts', k(17), k(18, 3), 0.8, 1.2, 2.72, 3.05),
          EXPORT,
        ]} cam={[{ at: k(18, 3), s: 1.25, nx: 0.62, ny: 0.4 }]} />
      </Span>
      <Span from={k(19)} to={BLACK}><Bento /></Span>

      <Span from={BLACK} to={CHORUS}><Suspense /></Span>
      <Span from={CHORUS} to={TOTAL}><Finale /></Span>
    </AbsoluteFill>
  );
};
