// 还款日：账户自动扣款；第二种情况余额不足，日历变红，账户标红（逾期）。
// 脚本第六节“贷款”：动画：还款日，账户自动扣款；余额不足时日历变红。

import {ReactNode} from 'react';
import {fade, inOut, lerp, out, pop, range, roll, squash, wobble} from '../lib/math';
import {Account, At, DeskCalendar, Header, Icon, Pill} from '../lib/parts';
import {Sfx} from '../lib/sfx';
import {Stage, useTime} from '../lib/Stage';
import {C} from '../lib/theme';

export const LOAN_REPAY_SECONDS = 10;

const CAL: [number, number] = [520, 600];
const ACC: [number, number] = [1300, 600];
const SWAP_OUT = 4.4; // 第一种情况滑出
const SWAP_IN = 4.9; // 第二种情况滑入
const B = SWAP_IN + 0.5; // 第二种情况的时间起点

const Act = ({dx, o, children}: {dx: number; o: number; children: ReactNode}) => (
  <div style={{position: 'absolute', inset: 0, transform: `translateX(${dx}px)`, opacity: o}}>{children}</div>
);

const Badge = ({ok, s}: {ok: boolean; s: number}) => (
  <At x={CAL[0] + 170} y={CAL[1] - 160} s={s}>
    <div
      style={{
        width: 96,
        height: 96,
        borderRadius: 999,
        background: ok ? C.success : C.danger,
        border: '6px solid #fff',
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={ok ? 'check' : 'warning'} size={58} color="#fff" stroke={3} />
    </div>
  </At>
);

export const LoanRepay = () => {
  const t = useTime();

  // —— 第一种情况：余额够，自动扣款 ——
  const outK = inOut(range(t, SWAP_OUT, SWAP_IN));
  const cal1 = range(t, 0.6, 1.3);
  const take1 = range(t, 1.4, 2.4);
  const value1 = roll(t, 1.5, 0.6, 60, 39);
  const [s1x, s1y] = squash(t, 1.5, 0.05, 0.4);

  // —— 第二种情况：余额不够，逾期 ——
  const inK = inOut(range(t, SWAP_IN, B));
  const cal2 = range(t, B + 0.4, B + 1.1);
  const tryK = range(t, B + 1.2, B + 2.2); // 想扣但扣不动
  const tryY = -50 * Math.sin(Math.min(1, tryK * 1.6) * Math.PI * 0.5) * (1 - out(range(tryK, 0.6, 1)));
  const tryShake = wobble(t, B + 1.45, 16, 0.16, 0.22);
  const cardShake = wobble(t, B + 1.5, 12, 0.16, 0.25);
  const red = inOut(range(t, B + 2.3, B + 2.7));
  const overdue = t >= B + 2.5;
  const overdueBump = pop(t, B + 2.5, 0.4);

  return (
    <Stage>
      {/* 音效 */}
      <Sfx name="success" at={2.6} />
      <Sfx name="error" at={B + 2.3} />

      <Header>还款日</Header>

      {outK < 1 && (
        <Act dx={-1920 * outK} o={1 - outK}>
          <At x={960} y={290}>
            <Pill color={C.inkMuted} bg={C.cloud100} size={40}>
              余额够
            </Pill>
          </At>
          <At x={CAL[0]} y={CAL[1]}>
            <DeskCalendar w={380} pos={cal1} pages={['第 3 周', '还款日']} />
          </At>
          {t >= 2.4 && <Badge ok s={pop(t, 2.4, 0.45)} />}
          <At x={ACC[0]} y={ACC[1]} sx={s1x} sy={s1y}>
            <Account value={value1} />
          </At>
          {t >= 1.4 && take1 < 1 && (
            <At x={ACC[0] + 40} y={lerp(ACC[1] - 30, ACC[1] - 260, out(take1))} o={1 - range(take1, 0.6, 1)} s={pop(t, 1.4, 0.35)}>
              <Pill color={C.grapeInk} bg={C.grapeSoft} size={52}>
                −21 HTB
              </Pill>
            </At>
          )}
          {t >= 2.6 && (
            <At x={ACC[0]} y={ACC[1] + 230} s={pop(t, 2.6, 0.45)}>
              <Pill color={C.success} bg={C.successSoft} size={44}>
                <Icon name="check" size={44} color={C.success} stroke={3} />
                自动还款
              </Pill>
            </At>
          )}
        </Act>
      )}

      {t >= SWAP_IN && (
        <Act dx={1920 * (1 - inK)} o={inK}>
          <At x={960} y={290}>
            <Pill color={C.danger} bg={C.dangerSoft} size={40}>
              余额不够
            </Pill>
          </At>
          <At x={CAL[0]} y={CAL[1]}>
            <DeskCalendar w={380} pos={cal2} pages={['第 3 周', '还款日']} red={red} />
          </At>
          {overdue && <Badge ok={false} s={overdueBump} />}
          <At x={ACC[0] + cardShake} y={ACC[1]} s={1 + 0.05 * Math.sin(range(t, B + 2.5, B + 2.9) * Math.PI)}>
            <Account value={8} tone={overdue ? 'danger' : 'normal'} />
          </At>
          {tryK > 0 && tryK < 1 && (
            <At x={ACC[0] + 40 + tryShake} y={ACC[1] - 30 + tryY - 60 * out(range(tryK, 0, 0.3))} o={1 - range(tryK, 0.7, 1)}>
              <Pill color={C.grapeInk} bg={C.grapeSoft} size={52}>
                −21 HTB
              </Pill>
            </At>
          )}
          {t >= B + 2.8 && (
            <At x={ACC[0]} y={ACC[1] + 230} s={pop(t, B + 2.8, 0.45)} o={fade(t, B + 2.8, 0.15)}>
              <Pill color={C.danger} bg={C.dangerSoft} size={44}>
                <Icon name="warning" size={44} color={C.danger} stroke={2.6} />
                逾期
              </Pill>
            </At>
          )}
        </Act>
      )}
    </Stage>
  );
};
