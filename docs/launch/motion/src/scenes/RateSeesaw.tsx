// 利率：2% 像跷跷板一样上下摆动；“借钱的同学多了”利率升一点，“存款涨得快了”降一点；范围每周 1%～4%。
// 脚本第六节“利率由谁决定”：动画：2% 如跷跷板般上下摆动。

import {back, easeIn, fade, inOut, lerp, pop, range, squash, wobble} from '../lib/math';
import {At, Card, Header, Icon, Pill} from '../lib/parts';
import {IconName} from '../lib/icons';
import {Sfx} from '../lib/sfx';
import {Stage, useTime} from '../lib/Stage';
import {C} from '../lib/theme';

export const RATE_SECONDS = 13;

const PX = 880; // 支点
const PY = 800;
const HALF = 560; // 板长一半
const ARM = 400; // 两端方块离支点的距离
const TILT = 7; // 度
const SCALE_X = 1690;
const SCALE_TOP = 330; // 4%
const SCALE_BOTTOM = 800; // 1%

const RANGE_AT = 3.0;
const UP_AT = 5.0; // “借钱的同学多了”落到左端
const DOWN_AT = 8.0; // “存款涨得快了”落到右端
const LEVEL_AT = 10.6;

/** 板子角度（度，正数 = 左端往下） */
const tiltAt = (t: number) => {
  const rockEnv = Math.sin(Math.PI * range(t, 0.5, 3.0));
  const rock = 5 * Math.sin(((t - 0.5) / 1.25) * Math.PI * 2) * rockEnv;
  const up = TILT * back(range(t, UP_AT + 0.45, UP_AT + 1.25), 1.3);
  const down = -2 * TILT * back(range(t, DOWN_AT + 0.45, DOWN_AT + 1.45), 1.3);
  const level = TILT * inOut(range(t, LEVEL_AT, LEVEL_AT + 1.0));
  const thud = wobble(t, UP_AT + 0.3, 1.2, 0.3, 0.2) - wobble(t, DOWN_AT + 0.3, 1.2, 0.3, 0.2);
  return rock + up + down + level + thud;
};

const rateAt = (t: number) =>
  2 +
  0.3 * inOut(range(t, UP_AT + 0.6, UP_AT + 1.3)) -
  0.5 * inOut(range(t, DOWN_AT + 0.6, DOWN_AT + 1.5)) +
  0.2 * inOut(range(t, LEVEL_AT + 0.2, LEVEL_AT + 1.0));

const fmt = (r: number) => `${Number((Math.round(r * 10) / 10).toFixed(1))}%`;

const Block = ({icon, label, color, bg}: {icon: IconName; label: string; color: string; bg: string}) => (
  <Card w={380} h={190} style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14}}>
    <div style={{width: 78, height: 78, borderRadius: 999, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
      <Icon name={icon} size={48} color={color} stroke={2.4} />
    </div>
    <div style={{fontSize: 42, fontWeight: 800, whiteSpace: 'nowrap'}}>{label}</div>
  </Card>
);

export const RateSeesaw = () => {
  const t = useTime();
  const deg = tiltAt(t);
  const a = (deg * Math.PI) / 180;
  const r = rateAt(t);
  const dir = r > 2.05 ? 1 : r < 1.95 ? -1 : 0;
  const color = dir > 0 ? C.rise : dir < 0 ? C.fall : C.ink;

  // 方块随板子的端点走，身子保持竖直；从上方落下，落地挤一下。
  // side −1 是左端，deg>0 时往下（y 变大）；右端相反。
  const end = (side: -1 | 1, at: number) => {
    const x = PX + side * ARM * Math.cos(a);
    const rest = PY - 18 - 95 - side * ARM * Math.sin(a);
    const [sx, sy] = squash(t, at + 0.05, 0.12, 0.45);
    return {x, y: lerp(rest - 260, rest, easeIn(range(t, at - 0.3, at + 0.05))), sx, sy, o: fade(t, at - 0.3, 0.12)};
  };
  const L = end(-1, UP_AT);
  const R = end(1, DOWN_AT);

  const markerY = lerp(SCALE_BOTTOM, SCALE_TOP, (r - 1) / 3);
  const bandPulse = Math.sin(Math.PI * range(t, RANGE_AT, RANGE_AT + 0.9));

  const upTag = fade(t, UP_AT + 0.9, 0.25) * (1 - range(t, DOWN_AT + 0.5, DOWN_AT + 0.8));
  const downTag = fade(t, DOWN_AT + 1.1, 0.25) * (1 - range(t, LEVEL_AT, LEVEL_AT + 0.3));

  return (
    <Stage>
      {/* 音效 */}
      <Sfx name="tick" at={UP_AT + 0.6} />
      <Sfx name="tick" at={DOWN_AT + 0.6} />

      <Header>活期利率</Header>

      {/* 地面与支点 */}
      <div style={{position: 'absolute', left: PX - 520, top: 948, width: 1040, height: 8, borderRadius: 4, background: C.line}} />
      <svg width={1920} height={1080} style={{position: 'absolute', left: 0, top: 0}}>
        <path d={`M ${PX} ${PY} L ${PX - 95} 950 L ${PX + 95} 950 Z`} fill={C.dolphin} stroke={C.dolphin} strokeWidth={16} strokeLinejoin="round" />
      </svg>

      {/* 板子 */}
      <At x={PX} y={PY} r={-deg}>
        <div style={{width: HALF * 2, height: 36, borderRadius: 18, background: C.dolphinDeep, boxShadow: '0 8px 18px rgba(19,40,92,.18)'}} />
      </At>

      {t >= UP_AT - 0.3 && (
        <At x={L.x} y={L.y} sx={L.sx} sy={L.sy} o={L.o} origin="50% 100%">
          <Block icon="loan" label="借钱的同学多了" color={C.grapeInk} bg={C.grapeSoft} />
        </At>
      )}
      {t >= DOWN_AT - 0.3 && (
        <At x={R.x} y={R.y} sx={R.sx} sy={R.sy} o={R.o} origin="50% 100%">
          <Block icon="savings" label="存款涨得快了" color={C.seaInk} bg={C.seaSoft} />
        </At>
      )}

      {/* 利率：坐在支点上方，跟着板子轻轻起伏 */}
      <At x={PX} y={420 + wobble(t, UP_AT + 0.6, 10, 0.4, 0.3) + wobble(t, DOWN_AT + 0.6, 10, 0.4, 0.3) - 6 * Math.sin(((t - 0.5) / 1.25) * Math.PI * 2) * Math.sin(Math.PI * range(t, 0.5, 3.0))}>
        <div style={{textAlign: 'center', whiteSpace: 'nowrap'}}>
          <div style={{fontSize: 44, fontWeight: 700, color: C.inkMuted}}>每周</div>
          <div style={{fontSize: 170, fontWeight: 900, lineHeight: '180px', color, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em'}}>{fmt(r)}</div>
        </div>
      </At>
      {upTag > 0 && (
        <At x={PX + 330} y={330} o={upTag} s={pop(t, UP_AT + 0.9, 0.45)}>
          <Pill color={C.rise} bg="#fde4e4" size={40} pad={24}>
            ▲ 升一点
          </Pill>
        </At>
      )}
      {downTag > 0 && (
        <At x={PX + 330} y={330} o={downTag} s={pop(t, DOWN_AT + 1.1, 0.45)}>
          <Pill color={C.fall} bg={C.successSoft} size={40} pad={24}>
            ▼ 降一点
          </Pill>
        </At>
      )}

      {/* 右侧刻度：每周 1%～4% */}
      <div
        style={{
          position: 'absolute',
          left: SCALE_X - 16,
          top: SCALE_TOP - 16,
          width: 32,
          height: SCALE_BOTTOM - SCALE_TOP + 32,
          borderRadius: 16,
          background: C.cloud100,
          boxShadow: bandPulse > 0 ? `0 0 0 ${10 * bandPulse}px rgba(31,95,245,${0.25 * bandPulse})` : undefined,
        }}
      />
      {[1, 2, 3, 4].map((v) => {
        const y = lerp(SCALE_BOTTOM, SCALE_TOP, (v - 1) / 3);
        return (
          <div key={v} style={{position: 'absolute', left: SCALE_X + 40, top: y - 26, fontSize: 40, fontWeight: 700, color: C.inkMuted, lineHeight: '52px'}}>
            {v}%
          </div>
        );
      })}
      <At x={SCALE_X} y={markerY}>
        <div style={{width: 52, height: 52, borderRadius: 999, background: C.raised, border: `10px solid ${dir === 0 ? C.dolphin : color}`, boxSizing: 'border-box', boxShadow: '0 4px 10px rgba(19,40,92,.2)'}} />
      </At>
      {t >= RANGE_AT && (
        <At x={SCALE_X + 20} y={SCALE_BOTTOM + 110} s={pop(t, RANGE_AT + 0.2, 0.5)}>
          <Pill color={C.dolphinDeep} bg={C.cloud100} size={40} pad={26}>
            每周 1%～4%
          </Pill>
        </At>
      )}
    </Stage>
  );
};
