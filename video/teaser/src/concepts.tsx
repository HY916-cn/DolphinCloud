// The original motion graphics of the teaser: each explains one idea of Dolphin Cloud before its real screens.
// Frames are absolute (each scene sits in a Span that keeps the composition's frame numbers).
import React from 'react';
import { AbsoluteFill, Freeze, Img, interpolateColors, OffthreadVideo, staticFile, useCurrentFrame } from 'remotion';
import { BEAT, CHORUS, DEEP, END, H, W } from './time';

const B = BEAT, BAR = 4 * BEAT;
import { C, EASE_BELL, EASE_IN, EASE_OUT, EASE_SOFT, FONT, Icon, Logo, ramp, Reveal, settle, Settle, titleText, WaveLayer, WAVES, Waves } from './ui';
import { Chars, Focus, Leave, Roll, Underline, useSettle } from './type';

const CX = W / 2, CY = H / 2;
const at = (x: number, y: number, w: number, h: number): React.CSSProperties => ({ position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h });
const label = (color: string, size: number, weight = 800): React.CSSProperties => ({ fontFamily: FONT, fontWeight: weight, fontSize: size, lineHeight: 1.2, color, letterSpacing: '0.02em' });
// A thick-bottomed block, like the design system's chunky buttons.
const thick = (bg: string, edge: string, r = 64): React.CSSProperties => ({
  background: bg, borderRadius: r, boxShadow: `0 20px 0 ${edge}, 0 44px 90px rgba(19,40,92,0.12)`,
});
const Row: React.FC<{ style?: React.CSSProperties; children: React.ReactNode }> = ({ style, children }) => (
  <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center', alignItems: 'baseline', ...style }}>{children}</div>
);

// ── Bars 1–4 (起·承): a fan of Dolphin bills, then the pain of the hand-kept sheet ──────────────
const BILLS = [
  { v: '1', bg: 'linear-gradient(135deg, #f2f6ff 0%, #dbe5fc 100%)', ink: C.brandDeep, edge: C.cloud300, a: -27 },
  { v: '2', bg: `linear-gradient(135deg, #e6f8f6 0%, ${C.seaSoft} 100%)`, ink: C.seaInk, edge: C.sea, a: -9 },
  { v: '5', bg: `linear-gradient(135deg, #f3efff 0%, ${C.grapeSoft} 100%)`, ink: C.grapeInk, edge: '#9c86e8', a: 9 },
  { v: '10', bg: `linear-gradient(135deg, #fff8e2 0%, ${C.coinSoft} 100%)`, ink: C.coinInk, edge: C.coin, a: 27 },
];
const FAN = { x: CX, y: 2120, r: 1360 };
const Bill: React.FC<{ b: (typeof BILLS)[number]; at: number }> = ({ b, at: t }) => {
  const f = useCurrentFrame();
  const k = settle(f, t);
  const rad = (b.a * Math.PI) / 180;
  const x = FAN.x + FAN.r * Math.sin(rad), y = FAN.y - FAN.r * Math.cos(rad);
  return (
    <div style={{
      ...at(x, y + (1 - k) * 60, 840, 470), opacity: k, transform: `rotate(${b.a}deg) scale(${0.9 + 0.1 * k})`,
      borderRadius: 52, background: b.bg, overflow: 'hidden', boxSizing: 'border-box', border: `6px solid ${b.edge}`,
      boxShadow: '0 30px 80px rgba(19,40,92,0.16), 0 6px 16px rgba(19,40,92,0.08)',
    }}>
      <div style={{ position: 'absolute', right: -90, bottom: -110, width: 420, height: 420, borderRadius: 210, border: `28px solid ${b.edge}`, opacity: 0.25 }} />
      <div style={{ position: 'absolute', left: 40, top: 36, width: 110, height: 110, borderRadius: 55, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Logo size={86} /></div>
      <div style={{ position: 'absolute', left: 172, top: 52, ...label(b.ink, 56) }}>海豚银行</div>
      <div style={{ position: 'absolute', left: 44, bottom: 22, ...titleText(b.ink, 210) }}>{b.v}<span style={{ fontSize: 66, marginLeft: 18 }}>HTB</span></div>
    </div>
  );
};
const PAINS = [
  { text: '排队靠手算', icon: 'clock', dy: -40 },
  { text: '余额难随时查', icon: 'query', dy: 40 },
  { text: '对账全凭翻表格', icon: 'file-sheet', dy: -40 },
];
const GREY = { bg: '#e6ebf3', ink: '#5d6b86', edge: '#c3cddf' };
const LINE1 = 1420, LINE2 = 1640;
export const Everyday: React.FC = () => {
  const f = useCurrentFrame();
  const s3 = 2 * BAR, s4 = 3 * BAR;
  const back = ramp(f, s3, 40, EASE_SOFT);              // bar 3: the bills soften and back off
  const gone = ramp(f, s4 + 2 * B, 40, EASE_IN);        // bar 4, beats 3–4: everything old blurs away
  const shake = f < s3 + B ? 0 : Math.sin((f - s3 - B) * 0.9) * 22 * Math.exp(-(f - s3 - B) / 9);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: (1 - 0.72 * back) * (1 - gone), filter: `blur(${back * 16 + gone * 20}px)`, transform: `translateY(${-back * 90}px) scale(${1 - 0.2 * back})` }}>
        {BILLS.map((b, i) => <Bill key={b.v} b={b} at={4 + i * 7} />)}
      </AbsoluteFill>
      <Leave end={s3 + 4} dur={12}>
        <Row style={{ top: LINE1 }}><Chars text="在明德，每一张海豚币，" at={8} size={170} step={2} /></Row>
        <Row style={{ top: LINE2 }}><Chars text="都藏着攒钱的快乐。" at={BAR} size={170} step={2} color={C.brand} /></Row>
      </Leave>
      <AbsoluteFill style={{ opacity: 1 - gone, filter: `blur(${gone * 24}px)` }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 720, display: 'flex', justifyContent: 'center', gap: 80, transform: `translateX(${shake}px)` }}>
          {PAINS.map((p, i) => (
            <Reveal key={p.text} at={s3 + i * 6} style={{ marginTop: p.dy }}>
              <div style={{ height: 200, borderRadius: 100, background: GREY.bg, border: `5px solid ${GREY.edge}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 30, padding: '0 70px 0 34px' }}>
                <div style={{ width: 132, height: 132, borderRadius: 66, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={p.icon} size={80} color={GREY.ink} /></div>
                <span style={label(GREY.ink, 84)}>{p.text}</span>
              </div>
            </Reveal>
          ))}
        </div>
      </AbsoluteFill>
      <Leave end={2 * BAR + 2 * BAR} dur={12}>
        <Row style={{ top: LINE1 }}><Chars text="当手工表格，" at={s3 + 4} size={170} step={2} color={C.inkSoft} /></Row>
        <Row style={{ top: LINE2 }}><Chars text="跟不上全校的脚步——" at={s4} size={170} step={2} /></Row>
      </Leave>
    </AbsoluteFill>
  );
};

// ── Bars 5–8 (转·合): the bank goes to the cloud; three capsules become the icon; 你好，海豚云。 ──
const CAPS = [
  { text: '柜台秒办', icon: 'teller', bg: C.seaSoft, ink: C.seaInk, edge: C.sea, at: 2 * B },
  { text: '账户在线', icon: 'student', bg: C.cloud100, ink: C.brandDeep, edge: C.brand, at: BAR },
  { text: '账目自动算准', icon: 'check', bg: C.coinSoft, ink: C.coinInk, edge: C.coin, at: BAR + B },
];
const CAP_W = [860, 860, 1080], CAP_GAP = 90, CAP_Y = 1260;
export const ToCloud: React.FC<{ s: number }> = ({ s }) => {
  const f = useCurrentFrame();
  const s7 = s + 2 * BAR, s8 = s + 3 * BAR, end = s + 4 * BAR;
  const merge = ramp(f, s7 - 24, 24, EASE_IN);           // the capsules gather into the centre…
  const head = ramp(f, s7 - 24, 14, EASE_IN);
  const icon = settle(f, s7);                            // …and the icon settles on bar 7, beat 1
  const up = ramp(f, s7 + 2 * B, 30, EASE_SOFT);
  const out = ramp(f, end - 14, 14, EASE_IN);
  const sink = ramp(f, end - 20, 20, EASE_IN);
  const total = CAP_W.reduce((a, w) => a + w, 0) + CAP_GAP * 2;
  let x = CX - total / 2;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `translateY(${sink * 420}px)` }}><Waves starts={[s, s + 8, s + 16]} dur={48} /></AbsoluteFill>
      <AbsoluteFill style={{ opacity: 1 - head, filter: `blur(${head * 14}px)` }}>
        <Row style={{ top: 640 }}><Chars text="海豚银行，" at={s + 4} size={250} step={3} /><Chars text="正式上云。" at={s + 4 + 15} size={250} step={3} color={C.brand} /></Row>
      </AbsoluteFill>
      {CAPS.map((c, i) => {
        const w = CAP_W[i], cx = x + w / 2; x += w + CAP_GAP;
        const k = settle(f, s + c.at);
        return (
          <div key={c.text} style={{
            ...at(cx + (CX - cx) * merge, CAP_Y + (CY - CAP_Y) * merge, w, 220), ...thick(c.bg, c.edge, 110),
            opacity: k * (1 - merge), transform: `scale(${(0.96 + 0.04 * k) * (1 - 0.7 * merge)})`, filter: `blur(${merge * 10}px)`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 32,
          }}>
            <Icon name={c.icon} size={100} color={c.ink} /><span style={label(c.ink, 96)}>{c.text}</span>
          </div>
        );
      })}
      <AbsoluteFill style={{ opacity: 1 - out, filter: `blur(${out * 12}px)` }}>
        <div style={{ position: 'absolute', left: CX - 280, top: CY - 280 - up * 470, opacity: icon, transform: `scale(${0.9 + 0.1 * icon})` }}><Logo size={560} /></div>
        <Row style={{ top: 920 }}><Chars text="你好，" at={s7 + 2 * B + 6} size={170} step={3} color={C.inkSoft} /></Row>
        <Row style={{ top: 1120 }}>
          <div style={useSettle(s8, 0.92)}><span style={{ ...titleText(C.brand, 380), letterSpacing: '-0.02em' }}>海豚云。</span></div>
        </Row>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ── Bars 10–11: the counter in four chunky cards ────────────────────────────────────────────────
const Chip: React.FC<{ text: string; at: number }> = ({ text, at: t }) => (
  <Reveal at={t} dy={24}><span style={{ display: 'inline-block', padding: '14px 30px', borderRadius: 40, background: 'rgba(255,255,255,0.85)', ...label(C.inkSoft, 52, 700) }}>{text}</span></Reveal>
);
const LockMark: React.FC<{ at: number; size: number; color: string }> = ({ at: t, size, color }) => {
  const f = useCurrentFrame();
  const p = ramp(f, t, 14, EASE_OUT);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect width="18" height="11" x="3" y="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" transform={`translate(0 ${-(1 - p) * 4})`} />
    </svg>
  );
};
export const CounterCards: React.FC<{ s: number }> = ({ s: s0 }) => {
  const f = useCurrentFrame();
  const w = 790, h = 1060, gap = 60, x0 = (W - (4 * w + 3 * gap)) / 2;
  const starts = [0, 1, 2, 3].map((i) => s0 + i * B);
  const cards = [
    { bg: C.seaSoft, ink: C.seaInk, edge: '#9fdde8', icon: 'deposit', lines: ['面额自动汇总'],
      body: (s: number) => (<>
        <div style={{ display: 'flex', gap: 20 }}><Chip text="10 × 3" at={s + 8} /><Chip text="5 × 1" at={s + 12} /></div>
        <div style={{ ...titleText(C.seaInk, 230), marginTop: 40 }}><Roll from={0} to={35} at={s + 14} dur={30} /><span style={{ fontSize: 72, marginLeft: 16 }}>HTB</span></div>
      </>) },
    { bg: C.grapeSoft, ink: C.grapeInk, edge: '#d9c6f2', icon: 'withdraw', lines: ['智能配钞', '防透支锁'],
      body: (s: number) => (<>
        <div style={{ display: 'flex', gap: 20 }}><Chip text="10 × 4" at={s + 8} /><Chip text="5 × 2" at={s + 12} /></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 36, marginTop: 40 }}>
          <span style={titleText(C.grapeInk, 230)}>50</span><LockMark at={s + 22} size={170} color={C.grapeInk} />
        </div>
      </>) },
    { bg: C.roseSoft, ink: C.roseInk, edge: '#f5c4d6', icon: 'exchange', lines: ['兑换扣款', '库存同步'],
      body: (s: number) => (<>
        <div style={{ display: 'flex', gap: 20 }}><Chip text="海豚贴纸 × 1" at={s + 8} /></div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 30, marginTop: 40 }}>
          <span style={titleText(C.roseInk, 230)}>−5</span>
          <span style={label(C.inkSoft, 56, 700)}>库存 60→<Roll from={60} to={59} at={s + 22} dur={12} /></span>
        </div>
      </>) },
    { bg: C.cloud100, ink: C.brandDeep, edge: C.cloud200, icon: 'retry', lines: ['错账冲正', '留痕不涂改'],
      body: (s: number) => (<>
        <div style={{ position: 'relative', display: 'inline-block', ...label(C.inkSoft, 76, 700) }}>
          存款 +400
          <Underline at={s + 10} color={C.danger} thick={8} dur={20} style={{ position: 'absolute', left: -6, right: -6, top: '52%' }} />
        </div>
        <div style={{ marginTop: 56, ...useSettleAt(s + 24) }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 18, padding: '22px 44px', borderRadius: 60, background: '#fff', ...label(C.brandDeep, 84) }}>
            <Icon name="retry" size={72} color={C.brandDeep} />已冲正
          </span>
        </div>
      </>) },
  ];
  return (
    <Leave end={s0 + 2 * BAR}>
      {cards.map((c, i) => {
        const s = settle(f, starts[i]);
        return (
          <div key={i} style={{
            position: 'absolute', left: x0 + i * (w + gap), top: CY - h / 2 - 10, width: w, height: h, boxSizing: 'border-box', padding: 72,
            ...thick(c.bg, c.edge), opacity: s, transform: `scale(${0.96 + 0.04 * s})`,
          }}>
            <div style={{ width: 170, height: 170, borderRadius: 52, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={c.icon} size={100} color={c.ink} /></div>
            <div style={{ marginTop: 70, height: 440 }}>{c.body(starts[i])}</div>
            <div style={{ ...label(C.ink, 86), letterSpacing: 0 }}>{c.lines.map((l) => <div key={l}>{l}</div>)}</div>
          </div>
        );
      })}
    </Leave>
  );
};
const useSettleAt = (t: number) => useSettle(t);

// ── Bar 22: three public tools ──────────────────────────────────────────────────────────────────
const TOOLS = [
  { text: '利率看板', icon: 'rate', bg: C.coinSoft, ink: C.coinInk },
  { text: '大屏时间', icon: 'clock', bg: C.cloud100, ink: C.brandDeep },
  { text: '文件传输', icon: 'transfer', bg: C.seaSoft, ink: C.seaInk },
];
export const Tools: React.FC<{ s: number }> = ({ s }) => (
  <Leave end={s + BAR}>
    <div style={{ position: 'absolute', left: 0, right: 0, top: CY - 130, display: 'flex', justifyContent: 'center', gap: 80 }}>
      {TOOLS.map((t, i) => (
        <Reveal key={t.text} at={s + i * 10}>
          <div style={{ width: 980, height: 260, borderRadius: 130, background: '#fff', boxShadow: '0 24px 70px rgba(19,40,92,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 44, padding: '0 46px', boxSizing: 'border-box' }}>
            <div style={{ width: 176, height: 176, borderRadius: 88, background: t.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={t.icon} size={104} color={t.ink} /></div>
            <span style={label(C.ink, 110)}>{t.text}</span>
          </div>
        </Reveal>
      ))}
    </div>
  </Leave>
);

// ── Bars 26–27: Monday interest on a timeline, then five fixed terms as steps ───────────────────
const STEPS = [['2周', 220], ['4周', 340], ['12周', 520], ['24周', 700], ['48周', 900]] as const;
export const Growth: React.FC<{ s: number }> = ({ s }) => {
  const f = useCurrentFrame();
  const x0 = 560, x1 = 3280;
  const grow = ramp(f, s, 54, EASE_BELL);
  const away = ramp(f, s + 3 * B, 30, EASE_SOFT);
  return (
    <Leave end={s + 2 * BAR}>
      <div style={{ position: 'absolute', inset: 0, transform: `translateY(${-away * 560}px) scale(${1 - away * 0.1})`, opacity: 1 - away * 0.55 }}>
        <div style={{ position: 'absolute', left: x0, top: CY - 7, width: x1 - x0, height: 14, borderRadius: 7, background: C.coin, transformOrigin: '0 50%', transform: `scaleX(${grow})` }} />
        {[0, 1, 2, 3].map((i) => {
          const x = x0 + ((i + 0.5) / 4) * (x1 - x0);
          const t = s + 8 + i * 12;
          const k = settle(f, t);
          return (
            <div key={i} style={{ ...at(x, CY, 400, 600) }}>
              <div style={{ position: 'absolute', left: 200 - 40, top: 300 - 40, width: 80, height: 80, borderRadius: 40, background: C.coin, boxShadow: `0 0 0 16px #fff, 0 0 0 ${16 + k * 26}px ${C.coin}33`, opacity: k, transform: `scale(${0.6 + 0.4 * k})` }} />
              <div style={{ position: 'absolute', top: 400, left: 0, right: 0, textAlign: 'center' }}><Chars text="周一" at={t + 4} size={84} step={3} /></div>
              <div style={{ position: 'absolute', top: 130, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
                <Reveal at={t + 8} dy={24}><span style={{ padding: '14px 36px', borderRadius: 50, background: C.coinSoft, ...label(C.coinInk, 60) }}>结息</span></Reveal>
              </div>
            </div>
          );
        })}
        <div style={{ position: 'absolute', left: x0, top: CY - 420 }}><Reveal at={s + 30} dy={24}><span style={label(C.inkSoft, 70, 700)}>活期每周利率 1%～4%</span></Reveal></div>
      </div>
      {STEPS.map(([name, hgt], i) => {
        const t = s + 3 * B + 6 + i * 10;
        const p = ramp(f, t, 27, EASE_OUT);
        const x = 1100 + i * 410, base = 1960;
        return (
          <React.Fragment key={name}>
            <div style={{ position: 'absolute', left: x - 140, top: base - hgt, width: 280, height: hgt, borderRadius: '44px 44px 12px 12px', background: `linear-gradient(180deg, ${interpolateColors(i, [0, 4], [C.sea, '#0a91a6'])}, ${C.seaInk})`, transformOrigin: '50% 100%', transform: `scaleY(${p})`, opacity: p > 0 ? 1 : 0 }} />
            <div style={{ position: 'absolute', left: x - 200, width: 400, top: base - hgt * p - 130, textAlign: 'center', opacity: p, ...label(C.seaInk, 80) }}>{name}</div>
          </React.Fragment>
        );
      })}
    </Leave>
  );
};

// ── Bars 31–32: the credit gauge rises from 600 to 780; the limit goes up, the rate down ────────
const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
  const p = (a: number) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};
export const Gauge: React.FC<{ s: number }> = ({ s: s0 }) => {
  const f = useCurrentFrame();
  const gx = CX, gy = 1300, R = 620, A0 = 150, SWEEP = 240;
  const rise = ramp(f, s0 + 16, 80, EASE_OUT);
  const v = 600 + 180 * rise;
  const a = A0 + (SWEEP * v) / 1000;
  const kx = gx + R * Math.cos((a * Math.PI) / 180), ky = gy + R * Math.sin((a * Math.PI) / 180);
  const side = (i: number): React.CSSProperties => {
    const s = settle(f, s0 + 3 * B + i * 6);
    return { position: 'absolute', top: gy - 300, width: 940, height: 560, boxSizing: 'border-box', padding: '70px 80px', borderRadius: 64, background: '#fff', boxShadow: '0 24px 70px rgba(19,40,92,0.12)', opacity: s, transform: `scale(${0.96 + 0.04 * s})` };
  };
  return (
    <Leave end={s0 + 2 * BAR}>
      <div style={{ position: 'absolute', inset: 0, ...useSettle(s0) }}>
        <svg width={W} height={H} style={{ position: 'absolute' }}>
          <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stopColor="#5bc995" /><stop offset="1" stopColor={C.success} /></linearGradient></defs>
          <path d={arc(gx, gy, R, A0, A0 + SWEEP)} fill="none" stroke={C.cloud100} strokeWidth={84} strokeLinecap="round" />
          <path d={arc(gx, gy, R, A0, a)} fill="none" stroke="url(#g)" strokeWidth={84} strokeLinecap="round" />
          <circle cx={kx} cy={ky} r={52} fill="#fff" stroke={C.success} strokeWidth={16} />
        </svg>
        <div style={{ ...at(gx, gy - 60, 1000, 320), textAlign: 'center', ...titleText(C.ink, 300) }}>
          <Roll from={600} to={780} at={s0 + 16} dur={80} /><span style={{ fontSize: 100, marginLeft: 10 }}>分</span>
        </div>
        <div style={{ ...at(gx, gy + 190, 1000, 100), textAlign: 'center', ...label(C.inkSoft, 80, 700) }}>海豚信用分</div>
        <div style={{ ...at(gx - R * 0.87, gy + R * 0.5 + 110, 200, 80), textAlign: 'center', ...label(C.inkSoft, 56, 700) }}>0</div>
        <div style={{ ...at(gx + R * 0.87, gy + R * 0.5 + 110, 240, 80), textAlign: 'center', ...label(C.inkSoft, 56, 700) }}>1000</div>
      </div>
      <div style={{ ...side(0), left: 200 }}>
        <div style={label(C.inkSoft, 72, 700)}>可贷额度</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 20, marginTop: 50 }}>
          <span style={titleText(C.ink, 200)}><Roll from={130} to={205} at={s0 + 3 * B + 8} dur={44} /></span>
          <span style={label(C.inkSoft, 70, 700)}>HTB</span>
          <span style={{ ...titleText(C.success, 150), marginLeft: 'auto' }}>↑</span>
        </div>
      </div>
      <div style={{ ...side(1), right: 200 }}>
        <div style={label(C.inkSoft, 72, 700)}>贷款周利率</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 20, marginTop: 50 }}>
          <span style={titleText(C.ink, 200)}><Roll from={6.27} to={5.43} at={s0 + 3 * B + 14} dur={44} digits={2} /></span>
          <span style={label(C.inkSoft, 70, 700)}>%</span>
          <span style={{ ...titleText(C.success, 150), marginLeft: 'auto' }}>↓</span>
        </div>
      </div>
    </Leave>
  );
};

// ── Bars 36–37: three lines of defence ──────────────────────────────────────────────────────────
const FlowLock: React.FC<{ t: number }> = ({ t }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: 'relative', width: 720, height: 300 }}>
      {[0, 1, 2].map((i) => {
        const p = ramp(f, t + 6 + i * 6, 22, EASE_BELL);
        return <div key={i} style={{ position: 'absolute', left: 0, top: 40 + i * 86, width: [420, 340, 470][i], height: 50, borderRadius: 25, background: `${C.brand}${['55', '40', '30'][i]}`, transformOrigin: '0 50%', transform: `scaleX(${p})` }} />;
      })}
      <div style={{ position: 'absolute', right: 0, top: 30, ...useSettle(t + 26) }}><LockMark at={t + 34} size={240} color={C.brand} /></div>
    </div>
  );
};
// A coin with its thickness: the rim below, the face on top with its inner ring.
const COIN_W = 210, COIN_RY = 30, COIN_T = 26;
const Coin: React.FC<{ x: number; y: number; p: number }> = ({ x, y, p }) => (
  <svg width={COIN_W} height={COIN_RY * 2 + COIN_T + 4} viewBox={`-2 -2 ${COIN_W + 4} ${COIN_RY * 2 + COIN_T + 4}`}
    style={{ position: 'absolute', left: x, top: y - (1 - p) * 50, opacity: p, overflow: 'visible' }}>
    <defs>
      <linearGradient id="rim" x1="0" x2="1"><stop offset="0" stopColor="#c98a12" /><stop offset="0.45" stopColor="#f0b62c" /><stop offset="1" stopColor="#b57a0c" /></linearGradient>
      <linearGradient id="face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffd970" /><stop offset="1" stopColor="#ffbe2e" /></linearGradient>
    </defs>
    <path d={`M0 ${COIN_RY} v${COIN_T} a${COIN_W / 2} ${COIN_RY} 0 0 0 ${COIN_W} 0 v${-COIN_T} z`} fill="url(#rim)" />
    {[0.3, 0.55, 0.8].map((k) => <path key={k} d={`M${COIN_W * 0.04} ${COIN_RY + COIN_T * k + 6} a${COIN_W * 0.48} ${COIN_RY} 0 0 0 ${COIN_W * 0.92} 0`} fill="none" stroke="#a86f08" strokeOpacity={0.35} strokeWidth={2} />)}
    <ellipse cx={COIN_W / 2} cy={COIN_RY} rx={COIN_W / 2} ry={COIN_RY} fill="url(#face)" stroke="#d9971a" strokeWidth={3} />
    <ellipse cx={COIN_W / 2} cy={COIN_RY} rx={COIN_W * 0.36} ry={COIN_RY * 0.68} fill="none" stroke="#c98a12" strokeOpacity={0.55} strokeWidth={4} />
  </svg>
);
const Coins: React.FC<{ t: number }> = ({ t }) => {
  const f = useCurrentFrame();
  const stack = (x: number, d: (k: number) => number) =>
    [0, 1, 2, 3, 4].map((k) => <Coin key={`${x}-${k}`} x={x} y={200 - k * (COIN_T + 2)} p={ramp(f, d(k), 14, EASE_OUT)} />);
  const ok = settle(f, t + 40);
  return (
    <div style={{ position: 'relative', width: 720, height: 300 }}>
      {stack(20, () => t + 4)}
      {stack(270, (k) => t + 6 + k * 6)}
      <div style={{ position: 'absolute', right: 0, top: 50, width: 190, height: 190, borderRadius: 95, background: C.successSoft, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: ok, transform: `scale(${0.96 + 0.04 * ok})` }}>
        <Icon name="check" size={120} color={C.success} />
      </div>
    </div>
  );
};
const Pulse: React.FC<{ t: number }> = ({ t }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: 'relative', width: 720, height: 300 }}>
      {[0, 1].map((i) => {
        const p = ramp(f, t + 10 + i * 18, 44, EASE_OUT);
        return <div key={i} style={{ ...at(360, 150, 220, 220), borderRadius: 110, border: `10px solid ${C.danger}`, opacity: (1 - p) * (p > 0 ? 0.6 : 0), transform: `scale(${1 + p * 1.1})`, boxSizing: 'border-box' }} />;
      })}
      <div style={{ ...at(360, 150, 220, 220), borderRadius: 110, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', ...useSettle(t + 4) }}>
        <Icon name="warning" size={130} color={C.danger} />
      </div>
    </div>
  );
};
export const Guard: React.FC<{ s: number }> = ({ s }) => {
  const w = 1040, h = 1180, gap = 80, x0 = (W - (3 * w + 2 * gap)) / 2;
  const items = [
    { t: s, bg: C.cloud100, lines: ['余额只由', '流水推出'], art: (t: number) => <FlowLock t={t} /> },
    { t: s + B, bg: C.coinSoft, lines: ['当班面额', '实点轧账'], art: (t: number) => <Coins t={t} /> },
    { t: s + 2 * B, bg: C.dangerSoft, lines: ['异常操作', '实时预警'], art: (t: number) => <Pulse t={t} /> },
  ];
  return (
    <Leave end={s + 2 * BAR}>
      {items.map((it, i) => (
        <div key={i} style={{ position: 'absolute', left: x0 + i * (w + gap), top: CY - h / 2 - 10, width: w }}>
          <Reveal at={it.t}>
            <div style={{ height: h, boxSizing: 'border-box', padding: 72, ...thick('#fff', C.cloud200) }}>
              <div style={{ height: 520, borderRadius: 48, background: it.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{it.art(it.t)}</div>
              <div style={{ ...label(C.ink, 104), letterSpacing: 0, marginTop: 90 }}>{it.lines.map((l) => <div key={l}>{l}</div>)}</div>
            </div>
          </Reveal>
        </div>
      ))}
    </Leave>
  );
};

// ── Bars 40–42: the 3×3 bento, its centre left frosted; the camera pushes into it ───────────────
const TW = 1060, TH = 600, GAP = 56, SE = 1500 / TW;
type Tile = { r: number; c: number; text: string; clip?: string; t?: number; png?: string };
const TILES: Tile[] = [
  { r: 0, c: 0, text: '存取配钞', clip: 'counter', t: 2.6 },
  { r: 0, c: 1, text: '文创兑换', png: 'st-exchange' },
  { r: 0, c: 2, text: '仿真存折', clip: 'book', t: 7.5 },
  { r: 1, c: 2, text: '学段匿名榜', png: 'st-ranking' },
  { r: 2, c: 2, text: '活期定期', clip: 'term', t: 2.4 },
  { r: 2, c: 1, text: '信用贷款', clip: 'loan', t: 5.6 },
  { r: 2, c: 0, text: '多角切换', png: 'st-switch' },
  { r: 1, c: 0, text: '经营风控', clip: 'admin', t: 1.5 },
];
// The frosted ninth card: light glass on the bright grid, dark glass in the deep ocean (`dark` 0–1), with slow water light.
// A market's candles, red up and green down, drawn once from a fixed random walk.
const CANDLES = (() => {
  let seed = 7, v = 300;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 34 }, () => {
    const o = v, c = v + (rnd() - 0.47) * 70;
    v = c;
    return { o, c, hi: Math.min(o, c) - 10 - rnd() * 30, lo: Math.max(o, c) + 10 + rnd() * 30 };
  });
})();
// The frosted ninth card: light glass on the bright grid, dark glass in the deep ocean (`dark` 0–1). Behind the frost a
// candlestick chart drifts, so blurred that only its red and green show.
export const Glass: React.FC<{ dark: number; children?: React.ReactNode }> = ({ dark, children }) => {
  const f = useCurrentFrame();
  const drift = Math.max(0, f - (DEEP - 3 * BAR)) / 60 * 14;  // from the start of the Bento grid (bar 46)
  return (
    <div style={{
      position: 'absolute', inset: 0, borderRadius: 40, overflow: 'hidden',
      background: `rgba(255,255,255,${0.5 - 0.44 * dark})`, border: `4px solid rgba(255,255,255,${0.95 - 0.75 * dark})`, boxSizing: 'border-box',
      boxShadow: `0 30px 90px rgba(${dark > 0.5 ? '0,0,0' : '19,40,92'},${0.12 + 0.2 * dark})`,
    }}>
      <svg width={TW} height={TH} style={{ position: 'absolute', inset: 0, filter: 'blur(16px)', opacity: 0.42 + 0.18 * dark }}>
        <g transform={`translate(${40 - drift} 20)`}>
          {CANDLES.map((k, i) => {
            const up = k.c < k.o, x = i * 38, color = up ? '#e0393e' : '#1aa36a';
            return (
              <g key={i}>
                <rect x={x + 13} y={k.hi} width={4} height={k.lo - k.hi} fill={color} />
                <rect x={x} y={Math.min(k.o, k.c)} width={30} height={Math.max(8, Math.abs(k.c - k.o))} rx={4} fill={color} />
              </g>
            );
          })}
        </g>
      </svg>
      {children}
    </div>
  );
};
export const Bento: React.FC<{ s: number }> = ({ s: s0 }) => {
  const f = useCurrentFrame();
  const gx = CX - (3 * TW + 2 * GAP) / 2, gy = CY - (3 * TH + 2 * GAP) / 2;
  const pull = ramp(f, s0, 40, EASE_SOFT);
  const push = ramp(f, s0 + 2 * BAR, BAR, EASE_SOFT);
  const s = (1.16 - 0.16 * pull) * (1 + (SE - 1) * push);
  return (
    <AbsoluteFill style={{ background: interpolateColors(push, [0, 1], [C.surface, C.deep]) }}>
      <AbsoluteFill style={{ transformOrigin: `${CX}px ${CY}px`, transform: `scale(${s})` }}>
        {TILES.map((tile, i) => {
          const on = settle(f, s0 + 10 + i * (B / 2));
          const style = { width: TW, height: TH, objectFit: 'cover' as const, objectPosition: '80% 0%', display: 'block' };
          return (
            <div key={tile.text} style={{
              position: 'absolute', left: gx + tile.c * (TW + GAP), top: gy + tile.r * (TH + GAP), width: TW, height: TH, borderRadius: 40, overflow: 'hidden',
              background: C.raised, border: `3px solid ${C.cloud100}`, boxSizing: 'border-box', boxShadow: '0 24px 70px rgba(19,40,92,0.1)',
              opacity: (0.28 + 0.72 * on) * (1 - push), transform: `scale(${0.96 + 0.04 * on})`, filter: `blur(${push * 22}px)`,
            }}>
              {tile.png ? <Img src={staticFile(`clips/${tile.png}.png`)} style={style} />
                : <Freeze frame={Math.round(tile.t! * 60)}><OffthreadVideo src={staticFile(`clips/${tile.clip}.mp4`)} muted style={style} /></Freeze>}
              <div style={{ position: 'absolute', left: 28, bottom: 28, padding: '16px 34px', borderRadius: 40, background: 'rgba(255,255,255,0.94)', boxShadow: '0 8px 24px rgba(19,40,92,0.14)', ...label(C.ink, 56) }}>{tile.text}</div>
            </div>
          );
        })}
        <div style={{ position: 'absolute', left: CX - TW / 2, top: CY - TH / 2, width: TW, height: TH, ...useSettle(s0 + 10) }}><Glass dark={push} /></div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ── Bars 43–45: the ninth card in the deep ocean; its edge light closes; 还有一个功能，即将揭晓。 ───────
export const CLOSED = DEEP + 96;
export const Suspense: React.FC = () => {
  const f = useCurrentFrame();
  const draw = ramp(f, DEEP, 96, EASE_BELL);
  const q = settle(f, CLOSED);
  const breathe = Math.sin(Math.PI * ramp(f, CLOSED + 16, 70, EASE_BELL));
  const float = ramp(f, DEEP + BAR + 2 * B, 44, EASE_SOFT);
  const len = 2 * (TW + TH - 4 * 40) + 2 * Math.PI * 40;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 60% 55% at 50% 45%, #173066 0%, ${C.deep} 70%)` }}>
      <div style={{
        position: 'absolute', left: CX - TW / 2, top: CY - TH / 2, width: TW, height: TH,
        transform: `translateY(${-float * 330}px) scale(${SE * (1 - 0.2 * float)})`, opacity: 1 - 0.72 * float, filter: `blur(${float * 14}px)`,
      }}>
        <Glass dark={1}>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{
              width: 230, height: 230, borderRadius: 115, background: 'rgba(255,255,255,0.12)', border: '3px solid rgba(255,255,255,0.35)', boxSizing: 'border-box',
              display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: q, transform: `scale(${(0.96 + 0.04 * q) * (1 + 0.05 * breathe)})`,
              boxShadow: `0 0 ${60 + 50 * breathe}px rgba(110,160,255,${0.25 + 0.2 * breathe})`,
            }}><span style={{ ...titleText('#fff', 150), lineHeight: 1 }}>?</span></div>
          </div>
        </Glass>
        <svg width={TW} height={TH} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
          <defs>
            <linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="0.5" stopColor={C.night} /><stop offset="1" stopColor="#ffe3a3" /></linearGradient>
            <filter id="soft"><feGaussianBlur stdDeviation="8" /></filter>
          </defs>
          {['url(#soft)', undefined].map((filter, i) => (
            <rect key={i} x={2} y={2} width={TW - 4} height={TH - 4} rx={40} fill="none" stroke="url(#edge)" strokeWidth={i ? 4 : 10}
              strokeDasharray={len} strokeDashoffset={len * (1 - draw)} filter={filter} opacity={draw > 0 ? (i ? 1 : 0.8) : 0} />
          ))}
        </svg>
      </div>
      <Row style={{ top: CY + 190 }}><Chars text="还有一个功能，" at={DEEP + BAR + 2 * B + 6} size={200} step={3} color="#fff" /></Row>
      <Row style={{ top: CY + 450 }}><Focus text="即将揭晓。" at={DEEP + BAR + 3 * B} dur={40} size={200} color={C.night} /></Row>
    </AbsoluteFill>
  );
};

// ── Bar 45 beat 4 on: a light tide floods up over the deep ocean, its waves settling back to the bottom ──
export const Tide: React.FC = () => {
  const f = useCurrentFrame();
  const t0 = CHORUS - B;
  const flood = ramp(f, t0 + 2, 26, EASE_BELL);
  const back = ramp(f, CHORUS, 54, EASE_SOFT);
  const peaks = [0.66, 0.52, 0.4];
  return (
    <AbsoluteFill>
      <WaveLayer i={0} height={(H + 200) * flood} color={C.surface} />
      {WAVES.map((l, i) => {
        const up = ramp(f, t0 + i * 2, 24, EASE_BELL);
        const hgt = up * (peaks[i] * H) * (1 - back) + back * l.h * 7;
        return <WaveLayer key={i} i={i} height={hgt} />;
      })}
    </AbsoluteFill>
  );
};

// ── Bars 46–49: the icon, 你好，海豚云。, 12月21日, 冬季发布会 · 正式上线 ─────────────────────────────
export const Finale: React.FC = () => {
  const f = useCurrentFrame();
  const lift = ramp(f, CHORUS + 2 * BAR, 36, EASE_SOFT);
  const y0 = CY - 340 - lift * 300;
  return (
    <Leave end={END} dur={16}>
      <div style={{ position: 'absolute', left: CX - 200, top: y0 - 200 }}><Settle at={CHORUS + B}><Logo size={400} /></Settle></div>
      <Row style={{ top: y0 + 250 }}>
        <Chars text="你好，" at={CHORUS + BAR} size={170} step={3} />
        <Chars text="海豚云。" at={CHORUS + BAR + 9} size={170} step={3} color={C.brand} />
      </Row>
      <Row style={{ top: y0 + 520 }}><div style={useSettle(CHORUS + 2 * BAR)}><span style={titleText(C.brand, 340)}>12月21日</span></div></Row>
      <Row style={{ top: y0 + 930 }}>
        <Chars text="冬季发布会 · 正式上线" at={CHORUS + 2 * BAR + 2 * B} size={104} step={2} dy={24} style={{ fontWeight: 700, letterSpacing: '0.06em' }} />
      </Row>
    </Leave>
  );
};

// ── Bar 50 to the end: the credits on warm paper ────────────────────────────────────────────────
// A logo cut from its transparent canvas (public/brand, 2000×1414) to the box [x0, x1] × [y0, y1], shown `width` wide.
const BrandLogo: React.FC<{ src: string; box: [number, number, number, number]; width: number }> = ({ src, box: [x0, x1, y0, y1], width }) => {
  const k = width / (x1 - x0);
  return (
    <div style={{ width, height: (y1 - y0) * k, overflow: 'hidden' }}>
      <Img src={staticFile(src)} style={{ width: 2000 * k, height: 1414 * k, marginLeft: -x0 * k, marginTop: -y0 * k, display: 'block' }} />
    </div>
  );
};
export const Credits: React.FC = () => {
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
        <Reveal at={END + 2 * B} dy={24}>
          <span style={{ fontFamily: FONT, fontWeight: 600, fontSize: 52, letterSpacing: '0.24em', color: '#76777c' }}>
            视频制作<span style={{ display: 'inline-block', width: '1.6em' }} />黄灏宇
          </span>
        </Reveal>
      </div>
    </AbsoluteFill>
  );
};

