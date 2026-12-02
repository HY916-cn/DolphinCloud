// 信用分：0～1000 的仪表盘，开户 600 分。“按时还钱”“常常存钱”出现，指针上升；“逾期”出现，指针下降。
// 脚本第六节“信用分”：动画：按时还钱、常常存钱的图标出现，指针上升；逾期的图标出现，指针下降。

import {back, fade, inOut, pop, range, wobble} from '../lib/math';
import {At, Card, Header, Icon} from '../lib/parts';
import {IconName} from '../lib/icons';
import {Sfx} from '../lib/sfx';
import {Stage, useTime} from '../lib/Stage';
import {C} from '../lib/theme';

export const CREDIT_SECONDS = 8;

const CX = 960;
const CY = 760;
const R = 330;
const W = 52;

type Event = {at: number; icon: IconName; label: string; delta: number; x: number; y: number; color: string; bg: string};
const EVENTS: Event[] = [
  {at: 1.0, icon: 'check', label: '按时还钱', delta: 30, x: 330, y: 470, color: C.success, bg: C.successSoft},
  {at: 2.6, icon: 'savings', label: '常常存钱', delta: 30, x: 330, y: 660, color: C.seaInk, bg: C.seaSoft},
  {at: 4.6, icon: 'warning', label: '逾期', delta: -50, x: 1600, y: 565, color: C.danger, bg: C.dangerSoft},
];

/** 分数随时间：每个事件出现后 0.35 秒，指针用 0.75 秒走到新分数（上升略冲过头，下降落定时晃一下） */
const scoreAt = (t: number) => {
  let s = 600;
  for (const e of EVENTS) {
    const k = range(t, e.at + 0.35, e.at + 1.1);
    s += e.delta * (e.delta > 0 ? back(k, 1.2) : inOut(k));
  }
  return s;
};

const polar = (score: number, r: number) => {
  const a = Math.PI - (score / 1000) * Math.PI;
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)] as const;
};

export const CreditScore = () => {
  const t = useTime();
  const raw = scoreAt(t);
  const dropWobble = wobble(t, EVENTS[2].at + 1.1, 6, 0.4, 0.25);
  const score = raw + dropWobble;
  const shown = Math.round(raw);
  const L = Math.PI * R;
  const [nx, ny] = polar(score, R - 70);
  const [kx, ky] = polar(score, R);
  const knobColor = C.success;

  return (
    <Stage>
      {/* 音效 */}
      <Sfx name="error" at={EVENTS[2].at} volume={0.65} />

      <Header>信用分</Header>

      <svg width={1920} height={1080} style={{position: 'absolute', left: 0, top: 0}}>
        <path d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`} fill="none" stroke={C.cloud100} strokeWidth={W} strokeLinecap="round" />
        <path
          d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
          fill="none"
          stroke={C.success}
          strokeWidth={W}
          strokeLinecap="round"
          strokeDasharray={`${(L * score) / 1000} ${L * 2}`}
        />
        <line x1={CX} y1={CY} x2={nx} y2={ny} stroke={C.ink} strokeWidth={16} strokeLinecap="round" />
        <circle cx={CX} cy={CY} r={28} fill={C.ink} />
        <circle cx={kx} cy={ky} r={36} fill={C.raised} stroke={knobColor} strokeWidth={10} />
        <text x={CX - R} y={CY + 80} textAnchor="middle" fontSize={44} fontWeight={700} fill={C.inkMuted}>
          0
        </text>
        <text x={CX + R} y={CY + 80} textAnchor="middle" fontSize={44} fontWeight={700} fill={C.inkMuted}>
          1000
        </text>
      </svg>

      <At x={CX} y={CY + 150}>
        <div style={{display: 'flex', alignItems: 'baseline', gap: 12, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'}}>
          <span style={{fontSize: 140, fontWeight: 800, lineHeight: '140px', letterSpacing: '-0.02em'}}>{shown}</span>
          <span style={{fontSize: 48, fontWeight: 700, color: C.inkMuted}}>分</span>
        </div>
      </At>

      {EVENTS.map((e, i) => {
        if (t < e.at) return null;
        const shake = i === 2 ? wobble(t, e.at + 0.35, 14, 0.18, 0.18) : 0;
        return (
          <At key={e.label} x={e.x + shake} y={e.y} s={pop(t, e.at, 0.5)} o={fade(t, e.at, 0.15)}>
            <Card w={480} h={150} style={{display: 'flex', alignItems: 'center', gap: 24, padding: '0 32px'}}>
              <div style={{width: 96, height: 96, flex: 'none', borderRadius: 999, background: e.bg, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                <Icon name={e.icon} size={58} color={e.color} stroke={2.4} />
              </div>
              <div style={{flex: 1, fontSize: 46, fontWeight: 800, whiteSpace: 'nowrap'}}>{e.label}</div>
              <div style={{fontSize: 46, fontWeight: 800, color: e.color, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums'}}>
                {e.delta > 0 ? `+${e.delta}` : `−${-e.delta}`}
              </div>
            </Card>
          </At>
        );
      })}
    </Stage>
  );
};
