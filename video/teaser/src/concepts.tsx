// The original motion graphics of the teaser: each explains one idea of Dolphin Cloud before its real screens.
// Frames are absolute (each scene sits in a Span that keeps the composition's frame numbers).
import React from 'react';
import { AbsoluteFill, Freeze, Img, interpolateColors, OffthreadVideo, staticFile, useCurrentFrame } from 'remotion';
import { bar, BEAT, CHORUS, DEEP, END, H, W } from './time';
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

// ── Bars 1–2: the waves rise, the icon, 你好，海豚云。 ─────────────────────────────────────────────
export const Brand: React.FC = () => {
  const f = useCurrentFrame();
  const up = ramp(f, bar(2), 27);
  const out = ramp(f, bar(3) - 14, 14, EASE_IN);
  const sink = ramp(f, bar(3) - 20, 20, EASE_IN);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `translateY(${sink * 420}px)` }}><Waves starts={[0, 8, 16]} dur={48} /></AbsoluteFill>
      <AbsoluteFill style={{ opacity: 1 - out, filter: `blur(${out * 12}px)` }}>
        <div style={{ position: 'absolute', left: CX - 230, top: CY - 230 - up * 250 }}><Settle at={bar(1, 3)}><Logo size={460} /></Settle></div>
        <Row style={{ top: CY + 70 }}>
          <Chars text="你好，" at={bar(2)} size={220} step={4} />
          <Chars text="海豚云。" at={bar(2, 3)} size={220} step={4} color={C.brand} />
        </Row>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ── Bars 3–4: a hand-kept spreadsheet folds into a Dolphin coin card ─────────────────────────────
const SHEET = [
  ['日期', '姓名', '存入', '支取', '余额', '核对'],
  ['11-03', '张同学', '20', '', '120', '✓'],
  ['11-04', '李同学', '', '15', '150', '?'],
  ['11-05', '王同学', '35', '', '1,40', '✗'],
  ['11-06', '陈同学', '12', '8', '??', '?'],
];
const WRONG = new Set(['2,4', '3,4', '4,4', '2,5', '3,5', '4,5']);
export const Ledger: React.FC = () => {
  const f = useCurrentFrame();
  const cw = 340, ch = 150, cols = 6, rows = SHEET.length;
  const x0 = CX - (cw * cols) / 2, y0 = CY - (ch * rows) / 2;
  const enter = ramp(f, bar(3), 27);
  const fold0 = bar(3, 3);
  const shiver = ramp(f, bar(3) + 18, 20) * (1 - ramp(f, fold0 - 6, 6));
  const card = settle(f, fold0 + 26);
  const move = ramp(f, bar(4), 36, EASE_SOFT);
  const sheen = ramp(f, bar(4), 40, EASE_BELL);
  const maxD = Math.hypot(cw * cols / 2, ch * rows / 2);
  return (
    <Leave end={bar(5)}>
      <AbsoluteFill style={{ opacity: enter, transform: `translateY(${(1 - enter) * 48}px)`, filter: `blur(${(1 - enter) * 20}px)` }}>
        {SHEET.flatMap((row, r) => row.map((v, c) => {
          const cx = x0 + c * cw + cw / 2, cy = y0 + r * ch + ch / 2;
          const d = Math.hypot(cx - CX, cy - CY) / maxD;
          const p = ramp(f, fold0 + (1 - d) * 10, 34, EASE_BELL);
          const jx = Math.sin(f * 1.9 + r * 2.1 + c) * 3 * shiver, jy = Math.cos(f * 1.6 + c * 1.7) * 2 * shiver;
          const wrong = WRONG.has(`${r},${c}`);
          return (
            <div key={`${r}-${c}`} style={{
              ...at(cx + (CX - cx) * p + jx, cy + (CY - cy) * p + jy, cw, ch), boxSizing: 'border-box', border: '3px solid #c3cddf',
              background: r === 0 ? '#e7ecf5' : '#fbfcfe', display: 'flex', alignItems: 'center', justifyContent: 'center',
              opacity: 1 - p, transform: `scale(${1 - 0.75 * p})`,
              ...label(wrong ? '#c62828' : r === 0 ? '#5d6b86' : '#76839c', 64, r === 0 ? 800 : 600),
              fontStyle: r === 0 ? 'normal' : 'italic', textDecoration: wrong && v.length > 1 ? 'line-through' : 'none',
            }}>{v}</div>
          );
        }))}
      </AbsoluteFill>
      <div style={{
        ...at(CX - move * 700, CY, 1000, 620), opacity: card, transform: `scale(${(0.96 + 0.04 * card) * (1 - 0.12 * move)})`,
        borderRadius: 64, overflow: 'hidden', background: 'linear-gradient(135deg, #3d7bff 0%, #1f5ff5 45%, #1546c4 100%)',
        boxShadow: '0 30px 90px rgba(21,70,196,0.35), 0 8px 20px rgba(19,40,92,0.2)',
      }}>
        <div style={{ position: 'absolute', left: 64, top: 60, width: 150, height: 150, borderRadius: 75, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Logo size={120} /></div>
        <div style={{ position: 'absolute', right: 64, top: 70, width: 130, height: 130, borderRadius: 65, background: C.coin, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="coin" size={86} color={C.ink} />
        </div>
        <div style={{ position: 'absolute', left: 70, bottom: 190, ...label('rgba(255,255,255,0.8)', 54, 700) }}>海豚币</div>
        <div style={{ position: 'absolute', left: 64, bottom: 56, ...titleText('#fff', 150) }}>1,280<span style={{ fontSize: 64, marginLeft: 20 }}>HTB</span></div>
        <div style={{ position: 'absolute', top: -200, bottom: -200, width: 260, left: -400 + sheen * 1700, transform: 'rotate(20deg)', background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.35), rgba(255,255,255,0))' }} />
      </div>
      <div style={{ position: 'absolute', left: 1960, top: CY - 250 }}>
        <Chars text="明德海豚银行" at={bar(4) + 4} size={110} step={2} color={C.inkSoft} style={{ fontWeight: 700 }} />
        <div style={{ ...useSettle(bar(4) + 12), transformOrigin: '0 50%', marginTop: 30 }}><span style={titleText(C.brand, 240)}>线上业务平台</span></div>
      </div>
    </Leave>
  );
};

// ── Bars 5–6: one cloud, three ends ─────────────────────────────────────────────────────────────
const HUB = { x: CX, y: 620 };
const ENDS = [
  { x: CX - 1250, y: 1330, text: '柜台办理', icon: 'teller', bg: C.seaSoft, ink: C.seaInk, edge: C.sea, at: bar(5) },
  { x: CX, y: 1430, text: '学生账户', icon: 'student', bg: C.cloud100, ink: C.brandDeep, edge: C.brand, at: bar(5, 3) },
  { x: CX + 1250, y: 1330, text: '银行后台', icon: 'gauge', bg: C.coinSoft, ink: C.coinInk, edge: C.coin, at: bar(6) },
];
// The link from the hub to an end: a cubic from the hub's foot to the block's top.
const linkPts = (e: (typeof ENDS)[number]) => [[HUB.x, HUB.y + 250], [HUB.x, HUB.y + 520], [e.x, e.y - 400], [e.x, e.y - 130]];
const cubic = (p: number[][], t: number) => [0, 1].map((k) => (1 - t) ** 3 * p[0][k] + 3 * (1 - t) ** 2 * t * p[1][k] + 3 * (1 - t) * t * t * p[2][k] + t ** 3 * p[3][k]);
export const Topology: React.FC = () => {
  const f = useCurrentFrame();
  const pulse = bar(6, 3);
  return (
    <Leave end={bar(7)}>
      <svg width={W} height={H} style={{ position: 'absolute' }}>
        {ENDS.map((e, i) => {
          const p = linkPts(e);
          const g = ramp(f, e.at, 36, EASE_BELL);
          return <path key={i} d={`M${p[0]} C${p[1]} ${p[2]} ${p[3]}`} fill="none" stroke={C.cloud300} strokeWidth={12} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - g} opacity={g > 0 ? 1 : 0} />;
        })}
        {ENDS.map((e, i) => {
          const t = ramp(f, pulse, 30, EASE_SOFT);
          if (t <= 0 || t >= 1) return null;
          const [x, y] = cubic(linkPts(e), t);
          return <g key={i}><circle cx={x} cy={y} r={44} fill={e.edge} opacity={0.25} /><circle cx={x} cy={y} r={22} fill={e.edge} /></g>;
        })}
      </svg>
      <div style={{ ...at(HUB.x, HUB.y, 500, 500), ...useSettle(bar(5)), borderRadius: 120, background: '#fff', boxShadow: '0 30px 90px rgba(19,40,92,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Logo size={330} />
      </div>
      {ENDS.map((e) => {
        const s = settle(f, e.at + 24);
        const glow = ramp(f, pulse + 28, 10) * (1 - ramp(f, pulse + 40, 30, EASE_SOFT));
        return (
          <div key={e.text} style={{
            ...at(e.x, e.y, 720, 250), ...thick(e.bg, e.edge, 70), opacity: s, transform: `scale(${0.96 + 0.04 * s})`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 36, outline: `${glow * 18}px solid ${e.edge}55`,
          }}>
            <Icon name={e.icon} size={110} color={e.ink} /><span style={label(e.ink, 100)}>{e.text}</span>
          </div>
        );
      })}
      <Row style={{ top: 1790 }}>
        <Chars text="一笔流水，" at={pulse} size={140} step={2} />
        <Chars text="全校同源。" at={pulse + 14} size={140} step={2} color={C.brand} />
      </Row>
    </Leave>
  );
};

// ── Bars 7–8: the roles light up around the cloud, then the promise ─────────────────────────────
const ROLES = [
  { text: '学生', icon: 'student', bg: C.cloud100, ink: C.brandDeep, x: CX - 1180, y: CY - 360 },
  { text: '柜员', icon: 'teller', bg: C.seaSoft, ink: C.seaInk, x: CX + 1180, y: CY - 360 },
  { text: '财务 / 库管', icon: 'accountant', bg: C.grapeSoft, ink: C.grapeInk, x: CX - 1180, y: CY + 360 },
  { text: '行长 / 老师', icon: 'president', bg: C.coinSoft, ink: C.coinInk, x: CX + 1180, y: CY + 360 },
];
export const Roles: React.FC = () => {
  const f = useCurrentFrame();
  const q = ramp(f, bar(8) - 14, 16, EASE_IN);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: 1 - q, filter: `blur(${q * 14}px)`, transform: `scale(${1 - q * 0.04})` }}>
        <svg width={W} height={H} style={{ position: 'absolute' }}>
          {ROLES.map((r, i) => {
            const g = ramp(f, bar(7, i + 1), 30, EASE_BELL);
            const x1 = r.x + (r.x < CX ? 420 : -420);
            return <line key={i} x1={CX} y1={CY} x2={CX + (x1 - CX) * g} y2={CY + (r.y - CY) * g} stroke={C.cloud200} strokeWidth={8} strokeDasharray="4 22" strokeLinecap="round" />;
          })}
        </svg>
        <div style={{ ...at(CX, CY, 520, 520), ...useSettle(bar(7) - 10), borderRadius: 260, background: '#fff', boxShadow: '0 30px 90px rgba(19,40,92,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Logo size={340} />
        </div>
        {ROLES.map((r, i) => (
          <div key={r.text} style={{ ...at(r.x, r.y, 860, 220), display: 'flex', justifyContent: r.x < CX ? 'flex-end' : 'flex-start' }}>
            <Reveal at={bar(7, i + 1)}>
              <div style={{ height: 220, borderRadius: 110, background: '#fff', boxShadow: '0 24px 70px rgba(19,40,92,0.12)', display: 'flex', alignItems: 'center', gap: 40, padding: '0 80px 0 36px' }}>
                <div style={{ width: 150, height: 150, borderRadius: 75, background: r.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={r.icon} size={92} color={r.ink} /></div>
                <span style={label(C.ink, 92)}>{r.text}</span>
              </div>
            </Reveal>
          </div>
        ))}
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: 480, top: CY - 380 }}><Chars text="账永远对得上，" at={bar(8)} size={250} step={3} /></div>
      <div style={{ position: 'absolute', right: 480, top: CY + 40, textAlign: 'right' }}><Chars text="孩子一用就会。" at={bar(8, 3)} size={250} step={3} color={C.brand} /></div>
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
export const CounterCards: React.FC = () => {
  const f = useCurrentFrame();
  const w = 790, h = 1060, gap = 60, x0 = (W - (4 * w + 3 * gap)) / 2;
  const starts = [bar(10), bar(10, 3), bar(11), bar(11, 3)];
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
    <Leave end={bar(12)}>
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
export const Tools: React.FC = () => (
  <Leave end={bar(23)}>
    <div style={{ position: 'absolute', left: 0, right: 0, top: CY - 130, display: 'flex', justifyContent: 'center', gap: 80 }}>
      {TOOLS.map((t, i) => (
        <Reveal key={t.text} at={bar(22, i + 1)}>
          <div style={{ width: 980, height: 260, borderRadius: 130, background: '#fff', boxShadow: '0 24px 70px rgba(19,40,92,0.12)', display: 'flex', alignItems: 'center', gap: 44, padding: '0 46px', boxSizing: 'border-box' }}>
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
export const Growth: React.FC = () => {
  const f = useCurrentFrame();
  const x0 = 560, x1 = 3280;
  const grow = ramp(f, bar(26), 54, EASE_BELL);
  const away = ramp(f, bar(27), 30, EASE_SOFT);
  return (
    <Leave end={bar(28)}>
      <div style={{ position: 'absolute', inset: 0, transform: `translateY(${-away * 560}px) scale(${1 - away * 0.1})`, opacity: 1 - away * 0.55 }}>
        <div style={{ position: 'absolute', left: x0, top: CY - 7, width: x1 - x0, height: 14, borderRadius: 7, background: C.coin, transformOrigin: '0 50%', transform: `scaleX(${grow})` }} />
        {[0, 1, 2, 3].map((i) => {
          const x = x0 + ((i + 0.5) / 4) * (x1 - x0);
          const t = bar(26) + 8 + i * 12;
          const s = settle(f, t);
          return (
            <div key={i} style={{ ...at(x, CY, 400, 600) }}>
              <div style={{ position: 'absolute', left: 200 - 40, top: 300 - 40, width: 80, height: 80, borderRadius: 40, background: C.coin, boxShadow: `0 0 0 16px #fff, 0 0 0 ${16 + s * 26}px ${C.coin}33`, opacity: s, transform: `scale(${0.6 + 0.4 * s})` }} />
              <div style={{ position: 'absolute', top: 400, left: 0, right: 0, textAlign: 'center' }}><Chars text="周一" at={t + 4} size={84} step={3} /></div>
              <div style={{ position: 'absolute', top: 130, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
                <Reveal at={t + 8} dy={24}><span style={{ padding: '14px 36px', borderRadius: 50, background: C.coinSoft, ...label(C.coinInk, 60) }}>结息</span></Reveal>
              </div>
            </div>
          );
        })}
        <div style={{ position: 'absolute', left: x0, top: CY - 420 }}><Reveal at={bar(26, 3)} dy={24}><span style={label(C.inkSoft, 70, 700)}>活期每周利率 1%～4%</span></Reveal></div>
      </div>
      {STEPS.map(([name, hgt], i) => {
        const t = bar(27) + i * (BEAT / 2);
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
export const Gauge: React.FC = () => {
  const f = useCurrentFrame();
  const gx = CX, gy = 1300, R = 620, A0 = 150, SWEEP = 240;
  const rise = ramp(f, bar(31) + 16, 80, EASE_OUT);
  const v = 600 + 180 * rise;
  const a = A0 + (SWEEP * v) / 1000;
  const kx = gx + R * Math.cos((a * Math.PI) / 180), ky = gy + R * Math.sin((a * Math.PI) / 180);
  const side = (i: number): React.CSSProperties => {
    const s = settle(f, bar(32) + i * 6);
    return { position: 'absolute', top: gy - 300, width: 940, height: 560, boxSizing: 'border-box', padding: '70px 80px', borderRadius: 64, background: '#fff', boxShadow: '0 24px 70px rgba(19,40,92,0.12)', opacity: s, transform: `scale(${0.96 + 0.04 * s})` };
  };
  return (
    <Leave end={bar(33)}>
      <div style={{ position: 'absolute', inset: 0, ...useSettle(bar(31)) }}>
        <svg width={W} height={H} style={{ position: 'absolute' }}>
          <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stopColor="#5bc995" /><stop offset="1" stopColor={C.success} /></linearGradient></defs>
          <path d={arc(gx, gy, R, A0, A0 + SWEEP)} fill="none" stroke={C.cloud100} strokeWidth={84} strokeLinecap="round" />
          <path d={arc(gx, gy, R, A0, a)} fill="none" stroke="url(#g)" strokeWidth={84} strokeLinecap="round" />
          <circle cx={kx} cy={ky} r={52} fill="#fff" stroke={C.success} strokeWidth={16} />
        </svg>
        <div style={{ ...at(gx, gy - 60, 1000, 320), textAlign: 'center', ...titleText(C.ink, 300) }}>
          <Roll from={600} to={780} at={bar(31) + 16} dur={80} /><span style={{ fontSize: 100, marginLeft: 10 }}>分</span>
        </div>
        <div style={{ ...at(gx, gy + 190, 1000, 100), textAlign: 'center', ...label(C.inkSoft, 80, 700) }}>海豚信用分</div>
        <div style={{ ...at(gx - R * 0.87, gy + R * 0.5 + 110, 200, 80), textAlign: 'center', ...label(C.inkSoft, 56, 700) }}>0</div>
        <div style={{ ...at(gx + R * 0.87, gy + R * 0.5 + 110, 240, 80), textAlign: 'center', ...label(C.inkSoft, 56, 700) }}>1000</div>
      </div>
      <div style={{ ...side(0), left: 200 }}>
        <div style={label(C.inkSoft, 72, 700)}>可贷额度</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 20, marginTop: 50 }}>
          <span style={titleText(C.ink, 200)}><Roll from={130} to={205} at={bar(32) + 8} dur={44} /></span>
          <span style={label(C.inkSoft, 70, 700)}>HTB</span>
          <span style={{ ...titleText(C.success, 150), marginLeft: 'auto' }}>↑</span>
        </div>
      </div>
      <div style={{ ...side(1), right: 200 }}>
        <div style={label(C.inkSoft, 72, 700)}>贷款周利率</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 20, marginTop: 50 }}>
          <span style={titleText(C.ink, 200)}><Roll from={6.27} to={5.43} at={bar(32) + 14} dur={44} digits={2} /></span>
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
const Coins: React.FC<{ t: number }> = ({ t }) => {
  const f = useCurrentFrame();
  const disc = (x: number, k: number, d: number) => {
    const p = ramp(f, d, 14, EASE_OUT);
    return <div key={`${x}-${k}`} style={{ position: 'absolute', left: x, top: 250 - k * 44 - (1 - p) * 40, width: 200, height: 56, borderRadius: '50%', background: C.coin, border: `6px solid ${C.coinInk}55`, opacity: p, boxSizing: 'border-box' }} />;
  };
  const ok = settle(f, t + 40);
  return (
    <div style={{ position: 'relative', width: 720, height: 300 }}>
      {[0, 1, 2, 3, 4].map((k) => disc(40, k, t + 4))}
      {[0, 1, 2, 3, 4].map((k) => disc(300, k, t + 6 + k * 6))}
      <div style={{ position: 'absolute', right: 10, top: 40, width: 200, height: 200, borderRadius: 100, background: C.successSoft, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: ok, transform: `scale(${0.96 + 0.04 * ok})` }}>
        <Icon name="check" size={130} color={C.success} />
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
export const Guard: React.FC = () => {
  const w = 1040, h = 1180, gap = 80, x0 = (W - (3 * w + 2 * gap)) / 2;
  const items = [
    { t: bar(36), bg: C.cloud100, lines: ['余额只由', '流水推出'], art: (t: number) => <FlowLock t={t} /> },
    { t: bar(36, 3), bg: C.coinSoft, lines: ['当班面额', '实点轧账'], art: (t: number) => <Coins t={t} /> },
    { t: bar(37), bg: C.dangerSoft, lines: ['异常操作', '实时预警'], art: (t: number) => <Pulse t={t} /> },
  ];
  return (
    <Leave end={bar(38)}>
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
  { r: 0, c: 0, text: '存取配钞', clip: 'deposit', t: 4.0 },
  { r: 0, c: 1, text: '文创兑换', clip: 'exchange', t: 3.3 },
  { r: 0, c: 2, text: '仿真存折', clip: 'book', t: 6.6 },
  { r: 1, c: 2, text: '学段匿名榜', png: 'st-ranking' },
  { r: 2, c: 2, text: '活期定期', clip: 'term', t: 2.4 },
  { r: 2, c: 1, text: '信用贷款', clip: 'loan', t: 4.6 },
  { r: 2, c: 0, text: '多角切换', png: 'st-switch' },
  { r: 1, c: 0, text: '经营风控', clip: 'dashboard', t: 3.2 },
];
// The frosted ninth card: light glass on the bright grid, dark glass in the deep ocean (`dark` 0–1), with slow water light.
export const Glass: React.FC<{ dark: number; children?: React.ReactNode }> = ({ dark, children }) => {
  const f = useCurrentFrame();
  const t = f / 60;
  const blob = (x: number, y: number, r: number, color: string, a: number): React.CSSProperties => ({
    position: 'absolute', left: x - r, top: y - r, width: 2 * r, height: 2 * r, borderRadius: '50%', background: color, opacity: a, filter: 'blur(70px)',
  });
  return (
    <div style={{
      position: 'absolute', inset: 0, borderRadius: 40, overflow: 'hidden',
      background: `rgba(255,255,255,${0.55 - 0.48 * dark})`, border: `4px solid rgba(255,255,255,${0.95 - 0.75 * dark})`, boxSizing: 'border-box',
      boxShadow: `0 30px 90px rgba(${dark > 0.5 ? '0,0,0' : '19,40,92'},${0.12 + 0.2 * dark})`,
    }}>
      <div style={blob(300 + Math.sin(t * 0.9) * 120, 260 + Math.cos(t * 0.7) * 60, 240, C.brand, 0.16 + 0.3 * dark)} />
      <div style={blob(760 + Math.cos(t * 0.8) * 120, 360 + Math.sin(t * 1.1) * 60, 200, C.coin, 0.1 + 0.16 * dark)} />
      {children}
    </div>
  );
};
export const Bento: React.FC = () => {
  const f = useCurrentFrame();
  const gx = CX - (3 * TW + 2 * GAP) / 2, gy = CY - (3 * TH + 2 * GAP) / 2;
  const pull = ramp(f, bar(40), 40, EASE_SOFT);
  const push = ramp(f, bar(42), 4 * BEAT, EASE_SOFT);
  const s = (1.16 - 0.16 * pull) * (1 + (SE - 1) * push);
  return (
    <AbsoluteFill style={{ background: interpolateColors(push, [0, 1], [C.surface, C.deep]) }}>
      <AbsoluteFill style={{ transformOrigin: `${CX}px ${CY}px`, transform: `scale(${s})` }}>
        {TILES.map((tile, i) => {
          const on = settle(f, bar(40, 1 + i));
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
        <div style={{ position: 'absolute', left: CX - TW / 2, top: CY - TH / 2, width: TW, height: TH, ...useSettle(bar(40) + 10) }}><Glass dark={push} /></div>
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
  const float = ramp(f, bar(44, 3), 44, EASE_SOFT);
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
      <Row style={{ top: CY + 190 }}><Chars text="还有一个功能，" at={bar(44, 3) + 6} size={200} step={3} color="#fff" /></Row>
      <Row style={{ top: CY + 450 }}><Focus text="即将揭晓。" at={bar(45)} size={200} color={C.night} /></Row>
    </AbsoluteFill>
  );
};

// ── Bar 45 beat 4 on: a light tide floods up over the deep ocean, its waves settling back to the bottom ──
export const Tide: React.FC = () => {
  const f = useCurrentFrame();
  const t0 = bar(45, 4);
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
  const lift = ramp(f, bar(48), 36, EASE_SOFT);
  const y0 = CY - 340 - lift * 300;
  return (
    <Leave end={END} dur={16}>
      <div style={{ position: 'absolute', left: CX - 200, top: y0 - 200 }}><Settle at={bar(46, 2)}><Logo size={400} /></Settle></div>
      <Row style={{ top: y0 + 250 }}>
        <Chars text="你好，" at={bar(47)} size={170} step={3} />
        <Chars text="海豚云。" at={bar(47) + 9} size={170} step={3} color={C.brand} />
      </Row>
      <Row style={{ top: y0 + 520 }}><div style={useSettle(bar(48))}><span style={titleText(C.brand, 340)}>12月21日</span></div></Row>
      <Row style={{ top: y0 + 930 }}>
        <Chars text="冬季发布会 · 正式上线" at={bar(49)} size={104} step={2} dy={24} style={{ fontWeight: 700, letterSpacing: '0.06em' }} />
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
        <Reveal at={bar(50, 3)} dy={24}>
          <span style={{ fontFamily: FONT, fontWeight: 600, fontSize: 52, letterSpacing: '0.24em', color: '#76777c' }}>
            视频制作<span style={{ display: 'inline-block', width: '1.6em' }} />黄灏宇
          </span>
        </Reveal>
      </div>
    </AbsoluteFill>
  );
};

