// The teaser of docs/video/TEASER-SCRIPT.md. Every screen in a device is a recording of the real Dolphin Cloud
// (capture/scenes.mjs), played at 1x; timings come from the beat grid in time.ts.
import React from 'react';
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { bar, BEAT, CHORUS, FINAL_HIT, H, SILENCE, TOTAL, W } from './time';
import {
  C, Device, deviceSize, EASE_BELL, EASE_IN, EASE_SOFT, FONT, frameOf, Key, Logo, meta, onBeat, ramp, Reveal,
  Seg, settle, Settle, TitleCard, titleText, useCamera, Waves,
} from './ui';

const CX = W / 2, CY = H / 2;
type Kind = 'ipad' | 'phone' | 'display';
type Cam = { at: number; s: number; nx: number; ny: number; dur?: number };

// A device centred on (x, y), entering with M2 at `enter`; `cam` keys are given in screen fractions (0–1).
const Stage: React.FC<{ kind: Kind; segs: Seg[]; width: number; enter?: number; x?: number; y?: number; cam?: Cam[] }> = ({
  kind, segs, width, enter, x = CX, y = CY, cam = [],
}) => {
  const { sw, sh, ow, oh } = deviceSize(kind, segs[0].clip, width);
  const sx = x - sw / 2, sy = y - sh / 2;
  const keys: Key[] = [{ at: 0, s: 1, px: x, py: y }, ...cam.map((q) => ({ at: q.at, s: q.s, px: sx + q.nx * sw, py: sy + q.ny * sh, dur: q.dur }))];
  const transform = useCamera(keys);
  const f = useCurrentFrame();
  const p = enter === undefined ? 1 : settle(f, enter);
  return (
    <AbsoluteFill style={{ transformOrigin: '0 0', transform }}>
      <div style={{ position: 'absolute', left: x - ow / 2, top: y - oh / 2, width: ow, height: oh, opacity: p, transform: `scale(${0.96 + 0.04 * p})` }}>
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

// A span of absolute frames [from, to): children use absolute frame numbers (the Sequence offset is undone).
const Span: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => (
  <Sequence from={Math.round(from)} durationInFrames={Math.round(to) - Math.round(from)}>
    <Sequence from={-Math.round(from)} layout="none">{children}</Sequence>
  </Sequence>
);
// A two-phrase title card for bar n: the first phrase on beat 1, the second on beat 3.
const Title: React.FC<{ n: number; a: string; b: string }> = ({ n, a, b }) => (
  <Span from={bar(n)} to={bar(n + 1)}><TitleCard a={a} b={b} at={bar(n)} second={bar(n, 3)} end={bar(n + 1)} /></Span>
);

// ── Chapter 1: prologue (bars 1–4) ─────────────────────────────────────────────────────────────
const Prologue: React.FC = () => {
  const f = useCurrentFrame();
  const up = ramp(f, bar(3), 27); // the icon makes room for the title
  const out = ramp(f, bar(5) - 14, 14, EASE_IN);
  const sink = ramp(f, bar(5) - 20, 20, EASE_IN);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `translateY(${sink * 420}px)` }}><Waves starts={[0, 8, 16]} dur={48} /></AbsoluteFill>
      <AbsoluteFill style={{ opacity: 1 - out, filter: `blur(${out * 12}px)` }}>
        <div style={{ position: 'absolute', left: CX - 230, top: CY - 230 - up * 230 }}>
          <Settle at={bar(2)}><Logo size={460} /></Settle>
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, top: CY + 120, display: 'flex', justifyContent: 'center', gap: 8 }}>
          <Reveal at={bar(3)}><span style={titleText(C.ink, 200)}>你好，</span></Reveal>
          <Reveal at={bar(3, 3)}><span style={titleText(C.brand, 200)}>海豚云。</span></Reveal>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ── Chapter 2: the counter (bars 6–16, iPad) ───────────────────────────────────────────────────
const IPAD = 2560;
const DEPOSIT = onBeat('deposit', bar(6), bar(10));
const WITHDRAW = onBeat('withdraw', bar(10), bar(13));
const EXCHANGE = onBeat('exchange', bar(13), bar(17));
const counterCam: Cam[] = [
  { at: bar(6, 2), s: 1.14, nx: 0.42, ny: 0.66, dur: 40 }, // the notes
  { at: bar(8), s: 1, nx: 0.5, ny: 0.5 }, // the confirmation sheet
  { at: bar(8, 3), s: 1.14, nx: 0.82, ny: 0.5, dur: 40 }, // the receipt with the deposit
  { at: bar(10), s: 1, nx: 0.5, ny: 0.5, dur: 30 },
  { at: bar(10, 2), s: 1.14, nx: 0.4, ny: 0.5, dur: 40 }, // the amount and the notes to pay out
  { at: bar(12, 3), s: 1, nx: 0.5, ny: 0.5, dur: 40 },
  { at: bar(16), s: 1.16, nx: 0.84, ny: 0.2, dur: 40 }, // 已冲正 on the receipt
];

// ── Chapter 3: account, passbook, public tools (bars 18–32) ────────────────────────────────────
const PHONE = 820;
const ThreeDevices: React.FC = () => {
  const f = useCurrentFrame();
  const push = ramp(f, bar(20), 40, EASE_SOFT);
  const back = { opacity: 1 - push * 0.65, filter: `blur(${push * 14}px)`, transform: `scale(${1 - push * 0.06})`, transformOrigin: '50% 50%' };
  const lerp = (x: number, y: number) => x + (y - x) * push;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={back}>
        <Stage kind="display" width={1900} x={1760} y={880} enter={bar(18)} segs={[onBeat('home-desktop', bar(18), bar(22))]} />
      </AbsoluteFill>
      <AbsoluteFill style={back}>
        <Stage kind="ipad" width={1240} x={2860} y={1340} enter={bar(18) + 6} segs={[onBeat('home-ipad', bar(18), bar(22))]} />
      </AbsoluteFill>
      <AbsoluteFill style={{ transformOrigin: '0 0', transform: `translate(${lerp(980, CX)}px, ${lerp(1260, CY)}px) scale(${lerp(0.66, 1)}) translate(${-CX}px, ${-CY}px)` }}>
        <Stage kind="phone" width={PHONE} enter={bar(18) + 12} segs={[onBeat('home-phone', bar(18), bar(22))]} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
const BOOK = onBeat('book', bar(22), bar(26));
const SEND = onBeat('transfer-send', bar(30), bar(31, 3));
const GET = onBeat('transfer-get', bar(31, 3), bar(33));

// ── Chapter 4: growth, credit, the bank's guard (bars 34–50) ───────────────────────────────────
const TERM = onBeat('term', bar(36), bar(38));
const LOAN = onBeat('loan', bar(41), bar(43));
const ALERTS = onBeat('alerts', bar(46), bar(48));
const CREDIT = onBeat('credit', bar(39), bar(41));

const tiles = [
  ['st-ranking', '学段匿名排名'], ['st-settle', '当班面额轧账'], ['st-switch', '多角同机切换'],
  ['st-import', '批量导入开户'], ['st-audit', '操作审计日志'], ['st-terms', '学期完整结转'],
] as const;
const Bento: React.FC = () => {
  const f = useCurrentFrame();
  const tw = 1060, th = 700, gap = 64, labelH = 120;
  const gw = tw * 3 + gap * 2, gh = (th + labelH) * 2 + gap;
  const ox = CX - gw / 2, oy = CY - gh / 2 + 20;
  const pull = ramp(f, bar(48), 2 * BEAT, EASE_SOFT);
  const s = 2.3 + (1 - 2.3) * pull;
  const fx = ox + tw / 2, fy = oy + th / 2; // the first tile
  const px = fx + (CX - fx) * pull, py = fy + (CY - fy) * pull;
  const lit = [bar(48), bar(48, 3), bar(49), bar(49, 3), bar(50), bar(50, 3)];
  const out = ramp(f, SILENCE - 3, 3, EASE_IN);
  return (
    <AbsoluteFill style={{ transformOrigin: '0 0', transform: `translate(${CX - px * s}px, ${CY - py * s}px) scale(${s})`, opacity: 1 - out }}>
      {tiles.map(([clip, label], i) => {
        const x = ox + (i % 3) * (tw + gap), y = oy + Math.floor(i / 3) * (th + labelH + gap);
        const on = ramp(f, lit[i], 27);
        return (
          <div key={clip} style={{ position: 'absolute', left: x, top: y, width: tw }}>
            <div style={{
              width: tw, height: th, borderRadius: 40, overflow: 'hidden', background: C.raised, opacity: 0.35 + 0.65 * on,
              boxShadow: `0 24px 80px rgba(19,40,92,${0.06 + 0.12 * on})`, border: `3px solid ${on > 0.5 ? C.cloud200 : C.cloud100}`,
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

// ── Chapter 5: the suspense card (bars 51–54, no music) ────────────────────────────────────────
const CLOSED = bar(52) + 96;
const Suspense: React.FC = () => {
  const f = useCurrentFrame();
  const draw = ramp(f, bar(52), 96, EASE_BELL);
  const gone = ramp(f, bar(53) - 18, 18, EASE_IN);
  const w = 900, h = 1180, r = 96, len = 2 * (w + h - 4 * r) + 2 * Math.PI * r;
  const q = settle(f, CLOSED);
  const textOut = ramp(f, CHORUS - 24, 24, EASE_IN);
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <AbsoluteFill style={{ opacity: 1 - gone, filter: `blur(${gone * 16}px)` }}>
        <svg width={W} height={H} style={{ position: 'absolute' }}>
          <defs><filter id="glow"><feGaussianBlur stdDeviation="14" /></filter></defs>
          {[{ filter: 'url(#glow)', o: 0.9 }, { filter: undefined, o: 1 }].map((s, i) => (
            <rect key={i} x={CX - w / 2} y={CY - h / 2} width={w} height={h} rx={r} fill="none" stroke={C.brand} strokeWidth={10}
              strokeDasharray={len} strokeDashoffset={len * (1 - draw)} filter={s.filter} opacity={s.o * (draw > 0 ? 1 : 0)} />
          ))}
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ ...titleText('#fff', 520), fontWeight: 700, opacity: q, transform: `scale(${0.96 + 0.04 * q})` }}>?</div>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 24, opacity: 1 - textOut, filter: `blur(${textOut * 12}px)` }}>
        <Reveal at={bar(53)}><div style={titleText('#fff')}>还有一个功能，</div></Reveal>
        <Reveal at={bar(53, 3)}><div style={titleText('#5b8cff')}>即将揭晓。</div></Reveal>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ── Chapter 6: the date (bars 55–58) and the credits (bar 59 to the end) ───────────────────────
const END = bar(59);
const Finale: React.FC = () => {
  const f = useCurrentFrame();
  const lift = ramp(f, bar(57), 36, EASE_SOFT);
  const out = ramp(f, END - 16, 16, EASE_IN);
  const y0 = CY - 360 - lift * 300;
  return (
    <AbsoluteFill style={{ opacity: 1 - out, filter: `blur(${out * 14}px)` }}>
      <Waves starts={[bar(55), bar(55, 2), bar(55, 3)]} dur={40} scale={8} />
      <div style={{ position: 'absolute', left: CX - 200, top: y0 - 200 }}><Settle at={bar(55, 4)}><Logo size={400} /></Settle></div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: y0 + 260, display: 'flex', justifyContent: 'center' }}>
        <Reveal at={bar(56)}><span style={titleText(C.ink, 150)}>你好，<span style={{ color: C.brand }}>海豚云。</span></span></Reveal>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: y0 + 500, display: 'flex', justifyContent: 'center' }}>
        <Settle at={bar(57)}><span style={titleText(C.brand, 300)}>12月21日</span></Settle>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: y0 + 880, display: 'flex', justifyContent: 'center' }}>
        <Reveal at={bar(58)}><span style={{ ...titleText(C.ink, 96), fontWeight: 700 }}>冬季发布会 · 正式上线</span></Reveal>
      </div>
    </AbsoluteFill>
  );
};

// A logo cut from its transparent canvas (public/brand, 2000×1414) to the box [x0, x1] × [y0, y1], shown `width` wide.
const BrandLogo: React.FC<{ src: string; box: [number, number, number, number]; width: number }> = ({ src, box: [x0, x1, y0, y1], width }) => {
  const k = width / (x1 - x0);
  return (
    <div style={{ width, height: (y1 - y0) * k, overflow: 'hidden' }}>
      <Img src={staticFile(src)} style={{ width: 2000 * k, height: 1414 * k, marginLeft: -x0 * k, marginTop: -y0 * k, display: 'block' }} />
    </div>
  );
};
const PAPER = '#f5f2eb';
const Credits: React.FC = () => {
  const f = useCurrentFrame();
  const bg = ramp(f, END - 8, 24, EASE_SOFT);
  return (
    <AbsoluteFill style={{ background: `rgba(245,242,235,${bg})` }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: CY - 260, height: 520, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 150 }}>
        <Settle at={END}><BrandLogo src="brand/mingde.webp" box={[35, 1975, 250, 720]} width={1120} /></Settle>
        <Reveal at={END + 8} dy={24}><div style={{ fontFamily: FONT, fontWeight: 700, fontSize: 96, lineHeight: 1, color: '#b8875a', marginTop: -12 }}>×</div></Reveal>
        <Settle at={END + 14}><BrandLogo src="brand/dolphin-bank.webp" box={[196, 1803, 299, 1114]} width={970} /></Settle>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1912, display: 'flex', justifyContent: 'center' }}>
        <Reveal at={bar(59, 3)} dy={24}>
          <span style={{ fontFamily: FONT, fontWeight: 600, fontSize: 52, letterSpacing: '0.24em', color: '#76777c' }}>
            视频制作<span style={{ display: 'inline-block', width: '1.6em' }} />黄灏宇
          </span>
        </Reveal>
      </div>
    </AbsoluteFill>
  );
};

// The few sounds, each on the frame its cause appears (TEASER-SCRIPT.md §二.2).
const sounds: [string, number, number?][] = [
  ['air', 0], ['bell', bar(2), 0.3], ['subdrop', bar(4, 4)],
  ['tap', frameOf(DEPOSIT, 'confirm')], ['chime', frameOf(DEPOSIT, 'done') + 4],
  ['woodblock', frameOf(WITHDRAW, 'over')],
  ['tap', frameOf(EXCHANGE, 'confirm')], ['chime', frameOf(EXCHANGE, 'done') + 4], ['tap', frameOf(EXCHANGE, 'confirm2')],
  ['air', bar(18), 0.8], ['paper', frameOf(BOOK, 'opened') - 6],
  ['tap', frameOf(SEND, 'upload')], ['tap', frameOf(GET, 'take')],
  ['tap', frameOf(TERM, 'w48')], ['tap', frameOf(LOAN, 'confirm')], ['tap', frameOf(ALERTS, 'seen')],
  ['air', bar(48), 0.8], ['bell', CLOSED, 0.35], ['air', CHORUS], ['bell', FINAL_HIT, 1],
];
const Sounds: React.FC = () => (
  <>{sounds.map(([name, at, volume], i) => (
    <Sequence key={i} from={Math.round(at)} layout="none"><Audio src={staticFile(`sfx/${name}.wav`)} volume={volume ?? 1} /></Sequence>
  ))}</>
);

export const Teaser: React.FC = () => (
  <AbsoluteFill style={{ background: C.surface, fontFamily: FONT }}>
    <Audio src={staticFile('audio/mix.wav')} />
    <Sounds />
    <Span from={0} to={bar(5)}><Prologue /></Span>

    <Title n={5} a="柜台办理，" b="快得漂亮。" />
    <Span from={bar(6)} to={bar(17)}><Stage kind="ipad" width={IPAD} enter={bar(6)} segs={[DEPOSIT, WITHDRAW, EXCHANGE]} cam={counterCam} /></Span>

    <Title n={17} a="你的账户，" b="随时在线。" />
    <Span from={bar(18)} to={bar(22)}><ThreeDevices /></Span>
    <Span from={bar(22)} to={bar(26)}>
      <Stage kind="ipad" width={IPAD} enter={bar(22)} segs={[BOOK]} cam={[{ at: bar(25), s: 1.22, nx: 0.36, ny: 0.4, dur: 40 }]} />
    </Span>

    <Title n={26} a="不用登录，" b="抬手即用。" />
    <Span from={bar(27)} to={bar(30)}>
      <Stage kind="display" width={3000} enter={bar(27)} segs={[onBeat('board', bar(27), bar(30))]}
        cam={[{ at: bar(28), s: 1.32, nx: 0.17, ny: 0.56, dur: 40 }, { at: bar(29), s: 1.32, nx: 0.45, ny: 0.56, dur: 40 }]} />
    </Span>
    <Span from={bar(30)} to={bar(31, 3)}>
      <Stage kind="display" width={2800} enter={bar(30)} segs={[SEND]} cam={[{ at: bar(30, 4), s: 1.3, nx: 0.35, ny: 0.42, dur: 40 }]} />
    </Span>
    <Span from={bar(31, 3)} to={bar(33)}>
      <Stage kind="display" width={2800} segs={[GET]} cam={[{ at: bar(31, 3) - 1, s: 1.3, nx: 0.33, ny: 0.4, dur: 1 }]} />
    </Span>

    <Title n={33} a="存进来的钱，" b="会自己生长。" />
    <Span from={bar(34)} to={bar(36)}><Stage kind="phone" width={PHONE} enter={bar(34)} segs={[onBeat('interest', bar(34), bar(36))]} /></Span>
    <Span from={bar(36)} to={bar(38)}>
      <Stage kind="ipad" width={IPAD} enter={bar(36)} segs={[TERM]} cam={[{ at: bar(36), s: 1.2, ...tapAt('term', 'w12'), dur: 40 }]} />
    </Span>

    <Title n={38} a="守信有分，" b="借钱有数。" />
    <Span from={bar(39)} to={bar(41)}>
      <Stage kind="phone" width={PHONE} enter={bar(39)} segs={[CREDIT]} cam={[{ at: bar(39, 3), s: 1.15, nx: 0.5, ny: 0.3, dur: 40 }]} />
    </Span>
    <Span from={bar(41)} to={bar(43)}><Stage kind="ipad" width={IPAD} enter={bar(41)} segs={[LOAN]} /></Span>

    <Title n={43} a="看得见的秩序，" b="看不见的守护。" />
    <Span from={bar(44)} to={bar(46)}>
      <Stage kind="display" width={2800} enter={bar(44)} segs={[onBeat('dashboard', bar(44), bar(46), -40)]}
        cam={[{ at: bar(44, 3), s: 1.3, nx: 0.52, ny: 0.26, dur: 40 }]} />
    </Span>
    <Span from={bar(46)} to={bar(48)}><Stage kind="display" width={2800} enter={bar(46)} segs={[ALERTS]} /></Span>
    <Span from={bar(48)} to={SILENCE}><Bento /></Span>

    <Span from={SILENCE} to={CHORUS}><Suspense /></Span>
    <Span from={CHORUS} to={TOTAL}><Finale /></Span>
    <Span from={END - 8} to={TOTAL}><Credits /></Span>
  </AbsoluteFill>
);

