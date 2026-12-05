// The teaser of docs/video/TEASER-SCRIPT.md: original motion graphics (concepts.tsx) explain each idea, then the real
// Dolphin Cloud screens (capture/scenes.mjs, played at 1x) show its highlight; timings come from the beat grid in time.ts.
import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { bar, BEAT, CHORUS, DEEP, END, FINAL_HIT, H, TOTAL, W } from './time';
import { C, deviceSize, Device, EASE_SOFT, FONT, frameOf, Key, meta, onBeat, ramp, Screen, Seg, settle, Shell, titleText, useCamera } from './ui';
import { Chars, Focus, Highlight, Leave, Rise, Roll, Underline } from './type';
import { Bento, CLOSED, CounterCards, Credits, Everyday, Finale, Gauge, Growth, Guard, Suspense, Tide, ToCloud, Tools } from './concepts';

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
  <Span from={bar(n)} to={bar(n + 1)}><Leave end={bar(n + 1)} dur={8}>{children}</Leave></Span>
);
const abs = (style: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', ...style });

// ── The real screens: each shot is one continuous take, its beat 0 on the shot's first bar ───────────
const IPAD = 2560, PHONE = 820;
const COUNTER = onBeat('counter', bar(12), bar(17));
const B = BEAT;
const counterCam: Cam[] = [
  { at: bar(12) + 1.2 * B, s: 1.08, nx: 0.5, ny: 0.45, dur: 30 }, // the confirmation sheet
  { at: bar(12) + 3.4 * B, s: 1.18, nx: 0.8, ny: 0.42, dur: 36 }, // the receipt with the deposit
  { at: bar(12) + 6.4 * B, s: 1.16, nx: 0.42, ny: 0.45, dur: 36 }, // the amount over the balance
  { at: bar(12) + 11.6 * B, s: 1.06, nx: 0.6, ny: 0.45, dur: 30 }, // the reversal
  { at: bar(12) + 16 * B, s: 1.22, nx: 0.8, ny: 0.32, dur: 36 }, // 已冲正 on the receipt
];
const HOME = onBeat('home-phone', bar(19), bar(21));
const BOOK = onBeat('book', bar(21), bar(25));
const STAMP = frameOf(BOOK, 'opened') + 69; // the seal lands on the page
const BOARD = onBeat('board', bar(27), bar(29));
const GET = onBeat('transfer-get', bar(27), bar(29));
const INTEREST = onBeat('interest', bar(32), bar(34));
const TERM = onBeat('term', bar(32), bar(34));
const LOAN = onBeat('loan', bar(37), bar(40));
const ADMIN = onBeat('admin', bar(43), bar(46));

// Bars 18–20: the same balance on a computer, a tablet and a phone; then the phone comes forward with its real screen.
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
  const push = ramp(f, bar(19), 36, EASE_SOFT);
  const real = ramp(f, bar(19) + 16, 14, EASE_SOFT);
  const back = { opacity: 1 - push * 0.7, filter: `blur(${push * 14}px)`, transform: `scale(${1 - push * 0.05})`, transformOrigin: '50% 50%' };
  const grow = (i: number) => 0.96 + 0.04 * settle(f, bar(18) + i * 6);
  const enter = (i: number) => ({ opacity: settle(f, bar(18) + i * 6), transform: `scale(${grow(i)})` });
  const pw = PHONE, ph = (PHONE * 844) / 390, pbez = pw * 0.045;
  const k = 0.5 + 0.5 * push, px = 3240 + (CX - 3240) * push, py = 1270 + (CY - 1270) * push;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={back}>
        <div style={{ position: 'absolute', left: 1230 - 830, top: 980 - 520, ...enter(0) }}>
          <Shell kind="display" sw={1640} sh={1025}><Balance sw={1640} sh={1025} at={bar(18) + 10} /></Shell>
        </div>
        <div style={{ position: 'absolute', left: 2560 - 520, top: 1240 - 360, ...enter(1) }}>
          <Shell kind="ipad" sw={1000} sh={695}><Balance sw={1000} sh={695} at={bar(18) + 14} /></Shell>
        </div>
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: px - pw / 2 - pbez, top: py - ph / 2 - pbez, width: pw + 2 * pbez, height: ph + 2 * pbez, opacity: settle(f, bar(18) + 12), transform: `scale(${k * grow(2)})`, transformOrigin: '50% 50%' }}>
        <Shell kind="phone" sw={pw} sh={ph}>
          <div style={{ position: 'absolute', inset: 0, opacity: 1 - real }}><Balance sw={pw} sh={ph} at={bar(18) + 18} /></div>
          <div style={{ position: 'absolute', inset: 0, opacity: real }}><Screen segs={[HOME]} w={pw} h={ph} /></div>
        </Shell>
      </div>
    </AbsoluteFill>
  );
};

// Bars 27–28: the rate board (its 理财 panel blurred) and the pickup code, staggered side by side.
const Public: React.FC = () => {
  const f = useCurrentFrame();
  const dim = ramp(f, bar(27) + B, 36, EASE_SOFT);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: 1 - 0.5 * dim, filter: `blur(${dim * 10}px)` }}>
        <Stage kind="display" width={2060} x={1240} y={900} enter={bar(27)} segs={[BOARD]} />
      </AbsoluteFill>
      <Stage kind="display" width={1600} x={2700} y={1340} enter={bar(27) + 8} segs={[GET]}
        cam={[{ at: bar(27) + B, s: 1.2, ...tapAt('transfer-get', 'box'), dur: 36 }]} />
    </AbsoluteFill>
  );
};

// The few sounds, each on the frame its cause appears (TEASER-SCRIPT.md §二.2).
const sounds: [string, number, number?][] = [
  ['air', 0, 0.8], ['tap', bar(2), 0.6], ['woodblock', bar(3, 2), 0.45], ['air', bar(4, 3), 0.6],
  ['air', bar(5), 0.7], ['tap', bar(5, 3), 0.7], ['tap', bar(6), 0.7], ['tap', bar(6, 2), 0.7], ['bell', bar(7), 0.3], ['subdrop', bar(8, 4)],
  ...[0, 1, 2, 3].map((i): [string, number] => ['tap', bar(10) + i * B]),
  ['tap', frameOf(COUNTER, 'submit'), 0.7], ['tap', frameOf(COUNTER, 'confirm')], ['chime', frameOf(COUNTER, 'done') + 4],
  ['woodblock', frameOf(COUNTER, 'over')], ['tap', frameOf(COUNTER, 'reverse'), 0.7], ['tap', frameOf(COUNTER, 'confirm2')],
  ['air', bar(18), 0.8], ['paper', frameOf(BOOK, 'opened') - 6], ['tap', STAMP, 0.8],
  ['tap', frameOf(GET, 'take')],
  ...[0, 1, 2, 3, 4].map((i): [string, number, number] => ['tap', bar(30) + 3 * B + 6 + i * 10, 0.45]),
  ['tap', frameOf(TERM, 'w48')],
  ['air', bar(35), 0.7], ['chime', bar(35) + 3 * B, 0.7],
  ['tap', frameOf(LOAN, 'submit'), 0.7], ['tap', frameOf(LOAN, 'confirm')],
  ...[0, 1, 2].map((i): [string, number] => ['tap', bar(41) + i * B]),
  ['tap', frameOf(ADMIN, 'seen')],
  ['air', bar(46), 0.8], ['bell', CLOSED, 0.35], ['air', CHORUS - B], ['bell', FINAL_HIT, 1],
];
const Sounds: React.FC = () => (
  <>{sounds.map(([name, at, volume], i) => (
    <Sequence key={i} from={Math.round(at)} layout="none"><Audio src={staticFile(`sfx/${name}.wav`)} volume={volume ?? 1} /></Sequence>
  ))}</>
);

// A title card's second phrase comes half a beat after the first, so both have settled with a second still to read.
const T2 = (n: number) => bar(n) + B / 2;
export const Teaser: React.FC = () => (
  <AbsoluteFill style={{ background: C.surface, fontFamily: FONT }}>
    <Audio src={staticFile('audio/mix.wav')} />
    <Sounds />

    {/* Chapter 1: what Dolphin Cloud is (bars 1–8) */}
    <Span from={0} to={bar(5)}><Everyday /></Span>
    <Span from={bar(5)} to={bar(9)}><ToCloud s={bar(5)} /></Span>

    {/* Chapter 2: the counter and the student's account (bars 9–28) */}
    <Card n={9}>
      <div style={abs({ left: 420, top: CY - 360 })}>
        <div><Chars text="柜台办理，" at={bar(9)} size={280} step={2} /></div>
        <div style={{ display: 'inline-block', marginTop: 16 }}>
          <Chars text="快得漂亮。" at={T2(9)} size={280} step={2} color={C.brand} />
          <Underline at={T2(9) + 8} thick={24} dur={30} style={{ marginTop: 14, width: '90%' }} />
        </div>
      </div>
    </Card>
    <Span from={bar(10)} to={bar(12)}><CounterCards s={bar(10)} /></Span>
    <Span from={bar(12)} to={bar(17)}><Stage kind="ipad" width={IPAD} enter={bar(12)} segs={[COUNTER]} cam={counterCam} /></Span>

    <Card n={17}>
      <div style={abs({ left: 0, right: 0, top: CY - 170, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 30 })}>
        <Chars text="你的账户，" at={bar(17)} size={230} step={2} />
        <Highlight text="随时在线。" at={T2(17)} size={230} step={2} />
      </div>
    </Card>
    <Span from={bar(18)} to={bar(21)}><Everywhere /></Span>
    <Span from={bar(21)} to={bar(25)}>
      <Stage kind="ipad" width={IPAD} enter={bar(21)} segs={[BOOK]}
        cam={[{ at: STAMP - 34, s: 1.28, nx: 0.27, ny: 0.55, dur: 36 }, { at: bar(21) + 6 * B, s: 1.24, nx: 0.72, ny: 0.62, dur: 44 }]} />
    </Span>

    <Card n={25}>
      <div style={abs({ left: 0, right: 0, top: CY - 330, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 })}>
        <Chars text="不用登录，" at={bar(25)} size={150} color={C.inkSoft} step={2} />
        <Rise text="抬手即用。" at={T2(25)} size={330} step={3} dur={30} />
      </div>
    </Card>
    <Span from={bar(26)} to={bar(27)}><Tools s={bar(26)} /></Span>
    <Span from={bar(27)} to={bar(29)}><Public /></Span>

    {/* Chapter 3: savings that grow, credit, the bank's guard (bars 29–48) */}
    <Card n={29}>
      <div style={abs({ left: 420, top: CY - 420 })}>
        <div><Chars text="存进来的钱，" at={bar(29)} size={220} step={2} /></div>
        <div style={{ marginTop: 6 }}><Rise text="会自己生长。" at={T2(29)} size={260} step={2} dur={30} stairs={28} /></div>
      </div>
    </Card>
    <Span from={bar(30)} to={bar(32)}><Growth s={bar(30)} /></Span>
    <Span from={bar(32)} to={bar(34)}>
      <Stage kind="phone" width={640} x={780} enter={bar(32)} segs={[INTEREST]} />
      <Stage kind="ipad" width={2000} x={2340} enter={bar(32) + 8} segs={[TERM]} cam={[{ at: bar(32) + 3 * B, s: 1.2, nx: 0.36, ny: 0.62, dur: 40 }]} />
    </Span>

    <Card n={34}>
      <DividerCard />
    </Card>
    <Span from={bar(35)} to={bar(37)}><Gauge s={bar(35)} /></Span>
    <Span from={bar(37)} to={bar(40)}><Stage kind="ipad" width={IPAD} enter={bar(37)} segs={[LOAN]} /></Span>

    <Card n={40}>
      <div style={abs({ left: 0, right: 0, top: CY - 290, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40 })}>
        <Chars text="看得见的秩序，" at={bar(40)} size={220} step={2} />
        <Focus text="看不见的守护。" at={T2(40)} size={220} dur={40} />
      </div>
    </Card>
    <Span from={bar(41)} to={bar(43)}><Guard s={bar(41)} /></Span>
    <Span from={bar(43)} to={bar(46)}>
      <Stage kind="display" width={2800} enter={bar(43)} segs={[ADMIN]}
        cam={[{ at: bar(43) + 0.5 * B, s: 1.22, nx: 0.52, ny: 0.32, dur: 36 }, { at: bar(43) + 3.6 * B, s: 1, nx: 0.5, ny: 0.5, dur: 24 },
          { at: frameOf(ADMIN, 'open') + 20, s: 1.14, ...tapAt('admin', 'seen'), dur: 36 }]} />
    </Span>
    <Span from={bar(46)} to={DEEP}><Bento s={bar(46)} /></Span>

    {/* Chapter 4: the ninth card (bars 49–51); chapter 5: the date and the credits (bar 52 to the end) */}
    <Span from={DEEP} to={CHORUS}><Suspense /></Span>
    <Span from={CHORUS - B} to={TOTAL}><Tide /></Span>
    <Span from={CHORUS} to={END}><Finale /></Span>
    <Span from={END - 8} to={TOTAL}><Credits /></Span>
  </AbsoluteFill>
);

// Bar 34: a rule grows down the middle; 守信有分， on its left, 借钱有数。 on its right.
function DividerCard() {
  const f = useCurrentFrame();
  const g = ramp(f, bar(34), 36, EASE_SOFT);
  return (
    <>
      <div style={abs({ left: CX - 7, top: CY - 230, width: 14, height: 460, borderRadius: 7, background: C.cloud300, transformOrigin: '50% 0', transform: `scaleY(${g})` })} />
      <div style={abs({ right: CX + 90, top: CY - 150 })}><Chars text="守信有分，" at={bar(34)} size={250} step={2} /></div>
      <div style={abs({ left: CX + 90, top: CY - 150 })}><Chars text="借钱有数。" at={T2(34)} size={250} step={2} color={C.brand} /></div>
    </>
  );
}
