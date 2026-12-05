// The teaser of docs/video/TEASER-SCRIPT.md: original motion graphics (concepts.tsx) explain each idea, then the real
// Dolphin Cloud screens (capture/scenes.mjs, played at 1x) show its highlight; timings come from the beat grid in time.ts.
import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { bar, CHORUS, DEEP, END, FINAL_HIT, H, TOTAL, W } from './time';
import { anchored, C, deviceSize, Device, EASE_SOFT, FONT, frameOf, Key, meta, onBeat, ramp, Screen, Seg, settle, Shell, titleText, useCamera } from './ui';
import { Chars, Focus, Highlight, Leave, Rise, Roll, Underline } from './type';
import { Bento, Brand, CLOSED, CounterCards, Credits, Finale, Gauge, Growth, Guard, Ledger, Roles, Suspense, Tide, Tools, Topology } from './concepts';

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
// A title card filling bar n: the first phrase on beat 1, the second on beat 3, each card with its own layout.
const Card: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => (
  <Span from={bar(n)} to={bar(n + 1)}><Leave end={bar(n + 1)}>{children}</Leave></Span>
);
const abs = (style: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', ...style });

// ── The real screens ────────────────────────────────────────────────────────────────────────────
const IPAD = 2560, PHONE = 820;
// Bars 12–14: deposit → the overdraft stop → a reversal, cut straight to each moment.
const DEPOSIT = anchored('deposit', 'confirm', bar(12, 3), bar(12), bar(13, 3));
const WITHDRAW = anchored('withdraw', 'over', bar(14), bar(13, 3), bar(14, 2));
const EXCHANGE = anchored('exchange', 'confirm2', bar(14, 3), bar(14, 2), bar(15));
const counterCam: Cam[] = [
  { at: bar(12) + 6, s: 1.1, nx: 0.5, ny: 0.45, dur: 40 }, // the confirmation sheet
  { at: bar(13) - 4, s: 1.18, nx: 0.8, ny: 0.45, dur: 36 }, // the receipt with the deposit
  { at: bar(13, 3), s: 1.2, nx: 0.42, ny: 0.48, dur: 1 }, // the amount over the balance
  { at: bar(14, 2), s: 1.06, nx: 0.6, ny: 0.4, dur: 1 },
  { at: bar(14, 3) + 6, s: 1.24, nx: 0.8, ny: 0.26, dur: 40 }, // 已冲正 on the receipt
];
const HOME = anchored('home-phone', 'scroll', bar(17) + 18, bar(16), bar(18));
const BOOK = anchored('book', 'open', bar(18, 2), bar(18), bar(21));
const STAMP = BOOK.from + (2.63 - BOOK.t0) * 60; // the seal lands on the page
const BOARD = onBeat('board', bar(23), bar(25));
const GET = anchored('transfer-get', 'typed', bar(23, 3), bar(23), bar(25));
const INTEREST = anchored('interest', 'scroll', bar(28, 2), bar(28), bar(30));
const TERM = anchored('term', 'w48', bar(28, 3), bar(28), bar(30));
const LOAN = anchored('loan', 'submit', bar(33, 2), bar(33), bar(35));
const DASH = onBeat('dashboard', bar(38), bar(38, 3), -40);
const ALERTS = anchored('alerts', 'seen', bar(39), bar(38, 3), bar(40));

// Bars 16–17: the same balance on a computer, a tablet and a phone; then the phone comes forward with its real screen.
const Balance: React.FC<{ sw: number; sh: number; at: number }> = ({ sw, sh, at }) => (
  <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: sw * 0.02 }}>
    <span style={{ fontFamily: FONT, fontWeight: 700, fontSize: Math.min(sw, sh) * 0.07, color: C.inkSoft, letterSpacing: '0.02em' }}>账户余额</span>
    <span style={titleText(C.ink, Math.min(sw * 0.16, sh * 0.22))}>
      <Roll from={0} to={1280} at={at} dur={54} /><span style={{ fontSize: '0.38em', marginLeft: '0.2em', color: C.inkSoft }}>HTB</span>
    </span>
  </div>
);
const Everywhere: React.FC = () => {
  const f = useCurrentFrame();
  const push = ramp(f, bar(17), 36, EASE_SOFT);
  const real = ramp(f, bar(17) + 16, 14, EASE_SOFT);
  const back = { opacity: 1 - push * 0.7, filter: `blur(${push * 14}px)`, transform: `scale(${1 - push * 0.05})`, transformOrigin: '50% 50%' };
  const grow = (i: number) => 0.96 + 0.04 * settle(f, bar(16) + i * 6);
  const enter = (i: number) => ({ opacity: settle(f, bar(16) + i * 6), transform: `scale(${grow(i)})` });
  const pw = PHONE, ph = (PHONE * 844) / 390, pbez = pw * 0.045;
  const k = 0.5 + 0.5 * push, px = 3240 + (CX - 3240) * push, py = 1270 + (CY - 1270) * push;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={back}>
        <div style={{ position: 'absolute', left: 1230 - 830, top: 980 - 520, ...enter(0) }}>
          <Shell kind="display" sw={1640} sh={1025}><Balance sw={1640} sh={1025} at={bar(16) + 10} /></Shell>
        </div>
        <div style={{ position: 'absolute', left: 2560 - 520, top: 1240 - 360, ...enter(1) }}>
          <Shell kind="ipad" sw={1000} sh={695}><Balance sw={1000} sh={695} at={bar(16) + 14} /></Shell>
        </div>
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: px - pw / 2 - pbez, top: py - ph / 2 - pbez, width: pw + 2 * pbez, height: ph + 2 * pbez, opacity: settle(f, bar(16) + 12), transform: `scale(${k * grow(2)})`, transformOrigin: '50% 50%' }}>
        <Shell kind="phone" sw={pw} sh={ph}>
          <div style={{ position: 'absolute', inset: 0, opacity: 1 - real }}><Balance sw={pw} sh={ph} at={bar(16) + 18} /></div>
          <div style={{ position: 'absolute', inset: 0, opacity: real }}><Screen segs={[HOME]} w={pw} h={ph} /></div>
        </Shell>
      </div>
    </AbsoluteFill>
  );
};

// Bars 23–24: the rate board (its 理财 panel blurred) and the pickup code, staggered side by side.
const Public: React.FC = () => {
  const f = useCurrentFrame();
  const dim = ramp(f, bar(24), 36, EASE_SOFT);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: 1 - 0.5 * dim, filter: `blur(${dim * 10}px)` }}>
        <Stage kind="display" width={2060} x={1240} y={900} enter={bar(23)} segs={[BOARD]} />
      </AbsoluteFill>
      <Stage kind="display" width={1600} x={2700} y={1340} enter={bar(23) + 8} segs={[GET]}
        cam={[{ at: bar(24), s: 1.2, ...tapAt('transfer-get', 'box'), dur: 40 }]} />
    </AbsoluteFill>
  );
};

// The few sounds, each on the frame its cause appears (TEASER-SCRIPT.md §二.2).
const sounds: [string, number, number?][] = [
  ['air', 0, 0.8], ['bell', bar(1, 3), 0.3], ['air', bar(3, 3), 0.6], ['tap', bar(4)],
  ['tap', bar(5) + 24, 0.7], ['tap', bar(5, 3) + 24, 0.7], ['tap', bar(6) + 24, 0.7], ['subdrop', bar(8, 4)],
  ['tap', bar(10)], ['tap', bar(10, 3)], ['tap', bar(11)], ['tap', bar(11, 3)],
  ['tap', frameOf(DEPOSIT, 'confirm')], ['chime', frameOf(DEPOSIT, 'done') + 4], ['woodblock', frameOf(WITHDRAW, 'over')],
  ['tap', frameOf(EXCHANGE, 'confirm2')],
  ['air', bar(16), 0.8], ['paper', frameOf(BOOK, 'opened') - 6], ['tap', STAMP, 0.8],
  ['tap', frameOf(GET, 'take')],
  ...[0, 1, 2, 3, 4].map((i): [string, number, number] => ['tap', bar(27) + i * 14.4, 0.45]),
  ['tap', frameOf(TERM, 'w48')],
  ['air', bar(31), 0.7], ['chime', bar(32), 0.7],
  ['tap', frameOf(LOAN, 'submit')],
  ['tap', bar(36)], ['tap', bar(36, 3)], ['tap', bar(37)],
  ['tap', frameOf(ALERTS, 'seen')],
  ['air', bar(40), 0.8], ['bell', CLOSED, 0.35], ['air', bar(45, 4)], ['bell', FINAL_HIT, 1],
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

    {/* Chapter 1: what Dolphin Cloud is (bars 1–8) */}
    <Span from={0} to={bar(3)}><Brand /></Span>
    <Span from={bar(3)} to={bar(5)}><Ledger /></Span>
    <Span from={bar(5)} to={bar(7)}><Topology /></Span>
    <Span from={bar(7)} to={bar(9)}><Roles /></Span>

    {/* Chapter 2: the counter and the student's account (bars 9–24) */}
    <Card n={9}>
      <div style={abs({ left: 420, top: CY - 360 })}>
        <div><Chars text="柜台办理，" at={bar(9)} size={280} /></div>
        <div style={{ display: 'inline-block', marginTop: 16 }}>
          <Chars text="快得漂亮。" at={bar(9, 3)} size={280} color={C.brand} />
          <Underline at={bar(9, 3) + 14} thick={24} style={{ marginTop: 14, width: '90%' }} />
        </div>
      </div>
    </Card>
    <Span from={bar(10)} to={bar(12)}><CounterCards /></Span>
    <Span from={bar(12)} to={bar(15)}><Stage kind="ipad" width={IPAD} enter={bar(12)} segs={[DEPOSIT, WITHDRAW, EXCHANGE]} cam={counterCam} /></Span>

    <Card n={15}>
      <div style={abs({ left: 0, right: 0, top: CY - 170, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 30 })}>
        <Chars text="你的账户，" at={bar(15)} size={230} />
        <Highlight text="随时在线。" at={bar(15, 3)} size={230} />
      </div>
    </Card>
    <Span from={bar(16)} to={bar(18)}><Everywhere /></Span>
    <Span from={bar(18)} to={bar(21)}>
      <Stage kind="ipad" width={IPAD} enter={bar(18)} segs={[BOOK]}
        cam={[{ at: STAMP - 30, s: 1.28, nx: 0.27, ny: 0.55, dur: 36 }, { at: bar(19, 3), s: 1.24, nx: 0.72, ny: 0.62, dur: 44 }]} />
    </Span>

    <Card n={21}>
      <div style={abs({ right: 420, top: CY - 360, textAlign: 'right' })}>
        <div><Chars text="不用登录，" at={bar(21)} size={170} color={C.inkSoft} step={2} /></div>
        <div style={{ marginTop: 10 }}><Rise text="抬手即用。" at={bar(21, 3)} size={330} step={4} /></div>
      </div>
    </Card>
    <Span from={bar(22)} to={bar(23)}><Tools /></Span>
    <Span from={bar(23)} to={bar(25)}><Public /></Span>

    {/* Chapter 3: savings that grow, credit, the bank's guard (bars 25–42) */}
    <Card n={25}>
      <div style={abs({ left: 420, top: CY - 420 })}>
        <div><Chars text="存进来的钱，" at={bar(25)} size={220} /></div>
        <div style={{ marginTop: 6 }}><Rise text="会自己生长。" at={bar(25, 3)} size={260} step={2} dur={30} stairs={28} /></div>
      </div>
    </Card>
    <Span from={bar(26)} to={bar(28)}><Growth /></Span>
    <Span from={bar(28)} to={bar(30)}>
      <Stage kind="phone" width={640} x={780} enter={bar(28)} segs={[INTEREST]} />
      <Stage kind="ipad" width={2000} x={2340} enter={bar(28) + 8} segs={[TERM]} cam={[{ at: bar(29), s: 1.2, nx: 0.36, ny: 0.62, dur: 40 }]} />
    </Span>

    <Card n={30}>
      <DividerCard />
    </Card>
    <Span from={bar(31)} to={bar(33)}><Gauge /></Span>
    <Span from={bar(33)} to={bar(35)}>
      <Stage kind="ipad" width={IPAD} enter={bar(33)} segs={[LOAN]} cam={[{ at: bar(34), s: 1.18, nx: 0.45, ny: 0.74, dur: 40 }]} />
    </Span>

    <Card n={35}>
      <div style={abs({ left: 0, right: 0, top: CY - 290, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40 })}>
        <Chars text="看得见的秩序，" at={bar(35)} size={220} step={2} />
        <Focus text="看不见的守护。" at={bar(35, 3)} size={220} />
      </div>
    </Card>
    <Span from={bar(36)} to={bar(38)}><Guard /></Span>
    <Span from={bar(38)} to={bar(40)}>
      <Stage kind="display" width={2800} enter={bar(38)} segs={[DASH, ALERTS]}
        cam={[{ at: bar(38) + 4, s: 1.24, nx: 0.52, ny: 0.3, dur: 36 }, { at: bar(38, 3), s: 1, nx: 0.5, ny: 0.5, dur: 1 },
          { at: bar(38, 3) + 4, s: 1.16, ...tapAt('alerts', 'seen'), dur: 36 }]} />
    </Span>
    <Span from={bar(40)} to={DEEP}><Bento /></Span>

    {/* Chapter 4: the ninth card (bars 43–45); chapter 5: the date and the credits (bar 46 to the end) */}
    <Span from={DEEP} to={CHORUS}><Suspense /></Span>
    <Span from={bar(45, 4)} to={TOTAL}><Tide /></Span>
    <Span from={CHORUS} to={END}><Finale /></Span>
    <Span from={END - 8} to={TOTAL}><Credits /></Span>
  </AbsoluteFill>
);

// Bar 30: a rule grows down the middle; 守信有分， on its left, 借钱有数。 on its right.
function DividerCard() {
  const f = useCurrentFrame();
  const g = ramp(f, bar(30), 36, EASE_SOFT);
  return (
    <>
      <div style={abs({ left: CX - 7, top: CY - 230, width: 14, height: 460, borderRadius: 7, background: C.cloud300, transformOrigin: '50% 0', transform: `scaleY(${g})` })} />
      <div style={abs({ right: CX + 90, top: CY - 150 })}><Chars text="守信有分，" at={bar(30)} size={250} /></div>
      <div style={abs({ left: CX + 90, top: CY - 150 })}><Chars text="借钱有数。" at={bar(30, 3)} size={250} color={C.brand} /></div>
    </>
  );
}
