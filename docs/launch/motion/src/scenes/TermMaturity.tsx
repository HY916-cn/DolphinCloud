// 定期到期：日历翻到“到期日”，锁打开，100 HTB 本金和一枚利息币自动回到账户，账户数字上涨。
// 脚本第六节“定期”：动画：到期日，钱和利息自动回到账户。

import {arc, back, easeIn, fade, inOut, lerp, out, pop, range, roll, squash} from '../lib/math';
import {Account, At, BOX_BODY, Chest, ClipAbove, Coin, DeskCalendar, Header, Icon, Note, Padlock, Pill} from '../lib/parts';
import {Sfx} from '../lib/sfx';
import {Stage, useTime} from '../lib/Stage';
import {C} from '../lib/theme';

export const TERM_MATURITY_SECONDS = 8;

const CAL: [number, number] = [330, 620];
const BOX: [number, number] = [830, 700];
const BOX_W = 340;
const BOX_TOP = BOX[1] - (BOX_W * BOX_BODY) / 2;
const ACC: [number, number] = [1570, 620];
const NOTE_W = 260;
const ABOVE: [number, number] = [BOX[0], BOX_TOP - NOTE_W / 2 - 40];
const FLIP_AT = 0.7;
const CHECK_AT = 1.3;
const UNLOCK_AT = 1.65;
const OPEN_AT = 2.15;
const RISE_AT = 2.55;
const FLY_AT = 2.95;
const LAND_AT = 3.75;
const COIN_AT = 3.35;
const COIN_LAND = 4.25;

export const TermMaturity = () => {
  const t = useTime();

  const calPos = range(t, FLIP_AT, FLIP_AT + 0.7);
  const check = pop(t, CHECK_AT, 0.45);

  const lockOpen = back(range(t, UNLOCK_AT, UNLOCK_AT + 0.3));
  const lockFall = easeIn(range(t, UNLOCK_AT + 0.35, UNLOCK_AT + 0.7));
  const lockO = 1 - range(t, UNLOCK_AT + 0.4, UNLOCK_AT + 0.7);
  const open = back(range(t, OPEN_AT, OPEN_AT + 0.5), 1.4);

  const bump = squash(t, LAND_AT, 0.04, 0.35)[0] - 1 + squash(t, COIN_LAND, 0.03, 0.35)[0] - 1;
  const value = t < COIN_LAND ? roll(t, LAND_AT, 0.5, 50, 150) : roll(t, COIN_LAND, 0.4, 150, 160);

  let note = null;
  if (t >= RISE_AT && t < LAND_AT) {
    if (t < FLY_AT) {
      const y = lerp(BOX_TOP + NOTE_W / 2 + 20, ABOVE[1], out(range(t, RISE_AT, FLY_AT)));
      note = (
        <ClipAbove bottom={BOX_TOP}>
          <At x={ABOVE[0]} y={y} r={90}>
            <Note w={NOTE_W} value={100} />
          </At>
        </ClipAbove>
      );
    } else {
      const k = range(t, FLY_AT, LAND_AT);
      const p = arc(k, ABOVE, [ACC[0], ACC[1] + 10], 140);
      note = (
        <At x={p.x} y={p.y} r={lerp(90, 0, inOut(k))} s={lerp(1, 0.6, inOut(k))} o={1 - range(k, 0.85, 1)}>
          <Note w={NOTE_W} value={100} />
        </At>
      );
    }
  }
  const coinK = range(t, COIN_AT, COIN_LAND);
  const coinP = arc(coinK, [BOX[0], BOX_TOP - 30], [ACC[0] + 60, ACC[1] + 10], 280);

  return (
    <Stage>
      {/* 音效 */}
      <Sfx name="tear" at={FLIP_AT} />
      <Sfx name="unlock" at={UNLOCK_AT} />
      <Sfx name="swish" at={FLY_AT} />
      <Sfx name="tick" at={LAND_AT} />
      <Sfx name="success" at={COIN_LAND + 0.4} />

      <Header>到期日</Header>

      <At x={CAL[0]} y={CAL[1]}>
        <DeskCalendar w={340} pos={calPos} pages={['第 4 周', '到期日']} />
      </At>
      {t >= CHECK_AT && (
        <At x={CAL[0] + 150} y={CAL[1] - 140} s={check}>
          <div style={{width: 96, height: 96, borderRadius: 999, background: C.success, border: '6px solid #fff', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
            <Icon name="check" size={56} color="#fff" stroke={3} />
          </div>
        </At>
      )}

      <At x={BOX[0]} y={BOX[1]}>
        <Chest w={BOX_W} open={open} />
      </At>
      {lockO > 0 && (
        <At x={BOX[0]} y={BOX[1] + 10 + lockFall * 200} o={lockO} r={lockFall * 25}>
          <Padlock w={96} shackle={lockOpen} />
        </At>
      )}

      <At x={ACC[0]} y={ACC[1]} sx={1 + bump} sy={1 - bump}>
        <Account value={value} />
      </At>

      {note}

      {t >= COIN_AT && t < COIN_LAND + 0.1 && (
        <At x={coinP.x} y={coinP.y} s={lerp(0.7, 0.9, out(coinK))} o={1 - range(t, COIN_LAND, COIN_LAND + 0.1)}>
          <Coin d={100} glow={1} />
        </At>
      )}

      {t >= COIN_LAND + 0.4 && (
        <At x={ACC[0] - 140} y={ACC[1] + 230} s={pop(t, COIN_LAND + 0.4, 0.45)} o={fade(t, COIN_LAND + 0.4, 0.15)}>
          <Pill color={C.ink} bg={C.cloud100} size={44}>
            本金 +100
          </Pill>
        </At>
      )}
      {t >= COIN_LAND + 0.6 && (
        <At x={ACC[0] + 150} y={ACC[1] + 230} s={pop(t, COIN_LAND + 0.6, 0.45)} o={fade(t, COIN_LAND + 0.6, 0.15)}>
          <Pill color={C.coinInk} bg={C.coinSoft} size={44}>
            利息 +10
          </Pill>
        </At>
      )}
    </Stage>
  );
};
