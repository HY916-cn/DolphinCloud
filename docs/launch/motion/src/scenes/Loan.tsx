// 贷款：银行借出 20 HTB（一张纸币），过 4 周收回 20 HTB 和一小枚利息币。
// 脚本第六节“贷款”：动画：银行借出 20 枚海豚币，几周后收回 20 枚和一小枚。

import {ReactNode} from 'react';
import {anticipate, arc, fade, lerp, out, pop, range, squash} from '../lib/math';
import {At, Bank, Card, Coin, DeskCalendar, Header, Icon, Note, Pill} from '../lib/parts';
import {Sfx} from '../lib/sfx';
import {Stage, useTime} from '../lib/Stage';
import {C} from '../lib/theme';

export const LOAN_SECONDS = 8;

const BANK_X = 400;
const ME_X = 1520;
const NOTE_Y = 850;
const NOTE_W = 280;
const LEND_AT = 1.25;
const LEND_END = 2.15;
const CAL_AT = 2.7;
const FLIP0 = 3.1;
const BACK_AT = 5.4;
const BACK_END = 6.3;
const COIN_AT = 5.65;
const COIN_END = 6.55;
const COIN_POS: [number, number] = [BANK_X + 210, NOTE_Y];

const Party = ({x, children, label}: {x: number; children: ReactNode; label: string}) => (
  <At x={x} y={500}>
    <Card w={330} h={340} style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18}}>
      {children}
      <div style={{fontSize: 48, fontWeight: 800, whiteSpace: 'nowrap'}}>{label}</div>
    </Card>
  </At>
);

export const Loan = () => {
  const t = useTime();

  let calPos = 0;
  for (let i = 0; i < 3; i++) calPos += range(t, FLIP0 + i * 0.55, FLIP0 + i * 0.55 + 0.5);
  const calO = fade(t, CAL_AT, 0.2) * (1 - range(t, BACK_AT - 0.6, BACK_AT - 0.35));
  const lendO = fade(t, 0.7, 0.2) * (1 - range(t, CAL_AT - 0.3, CAL_AT));

  // 纸币：借出去，再还回来
  const pre = anticipate(t, LEND_AT, 0.25) + anticipate(t, BACK_AT, 0.25);
  const goK = range(t, LEND_AT, LEND_END);
  const backK = range(t, BACK_AT, BACK_END);
  const p = t < BACK_AT ? arc(goK, [BANK_X, NOTE_Y], [ME_X, NOTE_Y], 220) : arc(backK, [ME_X, NOTE_Y], [BANK_X, NOTE_Y], 220);
  const tilt = 10 * Math.sin(Math.PI * (t < BACK_AT ? goK : backK)) * (t < BACK_AT ? 1 : -1);
  const [sx, sy] = t < BACK_AT ? squash(t, LEND_END, 0.08, 0.4) : squash(t, BACK_END, 0.08, 0.4);

  // 利息币：跟在后面
  const coinK = range(t, COIN_AT, COIN_END);
  const coinP = arc(coinK, [ME_X, NOTE_Y], COIN_POS, 300);
  const [csx, csy] = squash(t, COIN_END, 0.2, 0.45);

  return (
    <Stage>
      {/* 音效 */}
      <Sfx name="swish" at={LEND_AT} />
      <Sfx name="coin" at={LEND_END} />
      <Sfx name="swish" at={BACK_AT} />
      <Sfx name="coin" at={COIN_END} />

      <Header>贷款</Header>

      <Party x={BANK_X} label="海豚银行">
        <Bank size={180} />
      </Party>
      <Party x={ME_X} label="我">
        <div style={{width: 180, height: 180, borderRadius: 999, background: C.cloud100, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
          <Icon name="person" size={116} />
        </div>
      </Party>

      <At x={p.x} y={p.y + 12 * pre} r={tilt} sx={sx * (1 + 0.05 * pre)} sy={sy * (1 - 0.08 * pre)} z={2}>
        <Note w={NOTE_W} value={20} />
      </At>

      {t >= COIN_AT && (
        <At x={coinP.x} y={coinP.y} sx={csx} sy={csy} s={lerp(0.8, 1, out(coinK))} z={3}>
          <Coin d={80} glow={fade(t, COIN_END - 0.1, 0.4)} />
        </At>
      )}
      {t >= COIN_END + 0.2 && (
        <At x={COIN_POS[0] + 100} y={COIN_POS[1] - 90} s={pop(t, COIN_END + 0.2, 0.45)}>
          <Pill color={C.coinInk} bg={C.coinSoft} size={36} pad={22}>
            利息
          </Pill>
        </At>
      )}

      {lendO > 0 && (
        <At x={960} y={500} o={lendO} s={pop(t, 0.7, 0.5)}>
          <Pill color={C.grapeInk} bg={C.grapeSoft} size={56} pad={38}>
            借 20 HTB
          </Pill>
        </At>
      )}

      {calO > 0 && (
        <At x={960} y={500} s={pop(t, CAL_AT, 0.5)} o={calO}>
          <DeskCalendar w={280} pos={calPos} pages={['第 1 周', '第 2 周', '第 3 周', '第 4 周']} />
        </At>
      )}

      {t >= BACK_AT - 0.35 && (
        <At x={960} y={500} s={pop(t, BACK_AT - 0.35, 0.5)}>
          <Pill color={C.grapeInk} bg={C.grapeSoft} size={56} pad={38}>
            还 20 HTB + 利息
          </Pill>
        </At>
      )}
    </Stage>
  );
};

