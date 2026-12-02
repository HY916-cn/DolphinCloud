// 定期：先选期限（2/4/12/24/48 周，点中 4 周）；再把 100 HTB 放进带锁的盒子，日历翻过 4 周，
// 到期后盒子打开，钱回来，还多出一枚比活期多的利息币。
// 脚本第六节“定期”：动画：海豚币放入一个带锁的小盒子，日历翻过几周，盒子打开，多出的币比平时多。

import {anticipate, arc, back, easeIn, fade, inOut, lerp, out, pop, range, squash} from '../lib/math';
import {At, BOX_BODY, Chest, ClipAbove, Coin, DeskCalendar, Header, Note, Padlock, Pill} from '../lib/parts';
import {Sfx} from '../lib/sfx';
import {Stage, useTime} from '../lib/Stage';
import {C} from '../lib/theme';

export const TERM_DEPOSIT_SECONDS = 13;

// —— 第一步：选期限 ——
const TERMS = ['2 周', '4 周', '12 周', '24 周', '48 周'];
const PICK = 1;
const CHIP_W = 230;
const CHIP_GAP = 30;
const TAP_AT = 1.7;
const PARK_AT = 2.5; // 其他选项退场，“4 周”缩小停到日历上方
const CAL: [number, number] = [1600, 680];

// —— 第二步：放进盒子、锁上、等到期 ——
const NOTE_W = 300;
const HOME: [number, number] = [370, 660];
const BOX: [number, number] = [880, 720];
const BOX_W = 400;
const BOX_TOP = BOX[1] - (BOX_W * BOX_BODY) / 2;
const ABOVE: [number, number] = [BOX[0], BOX_TOP - NOTE_W / 2 - 30];
const SHOW_AT = 3.1;
const JUMP_AT = 3.9;
const OVER_AT = 4.7;
const IN_END = 5.05;
const SHUT_AT = 5.55;
const LOCK_AT = 5.9;
const CAL_AT = 6.3;
const FLIP0 = 6.9;
const FLIP_STEP = 0.6;
const PAGES = ['第 1 周', '第 2 周', '第 3 周', '第 4 周', '到期'];
const UNLOCK_AT = FLIP0 + FLIP_STEP * 4 + 0.2;
const OPEN_AT = UNLOCK_AT + 0.45;
const RISE_AT = OPEN_AT + 0.4;
const BACK_AT = RISE_AT + 0.4;
const BACK_END = BACK_AT + 0.75;
const COIN_AT = BACK_AT + 0.35;
const COIN_END = COIN_AT + 0.7;
const COIN_POS: [number, number] = [600, 660];

export const TermDeposit = () => {
  const t = useTime();

  // 期限选项
  const park = inOut(range(t, PARK_AT, PARK_AT + 0.55));
  const tapPress = anticipate(t, TAP_AT + 0.12, 0.24);
  const picked = t >= TAP_AT + 0.12;
  const rowX = (i: number) => 960 + (i - (TERMS.length - 1) / 2) * (CHIP_W + CHIP_GAP);

  // 盒子
  const boxIn = pop(t, SHOW_AT + 0.1, 0.5);
  const shut = easeIn(range(t, SHUT_AT - 0.3, SHUT_AT));
  const open = t < OPEN_AT ? 1 - shut : back(range(t, OPEN_AT, OPEN_AT + 0.5), 1.4);
  const [bsx, bsy] = squash(t, SHUT_AT, 0.06, 0.45);

  // 锁
  const lockDrop = out(range(t, LOCK_AT - 0.25, LOCK_AT));
  const lockOpen = back(range(t, UNLOCK_AT, UNLOCK_AT + 0.3));
  const lockFall = easeIn(range(t, UNLOCK_AT + 0.35, UNLOCK_AT + 0.7));
  const lockO = t < LOCK_AT - 0.25 ? 0 : 1 - range(t, UNLOCK_AT + 0.4, UNLOCK_AT + 0.7);
  const [lsx, lsy] = squash(t, LOCK_AT, 0.15, 0.4);

  // 日历
  let calPos = 0;
  for (let i = 0; i < 4; i++) calPos += range(t, FLIP0 + i * FLIP_STEP, FLIP0 + i * FLIP_STEP + 0.55);

  // 纸币：进盒、出盒
  const pre = anticipate(t, JUMP_AT, 0.25);
  let note = null;
  if (t >= SHOW_AT && t < IN_END) {
    if (t < OVER_AT) {
      const k = range(t, JUMP_AT, OVER_AT);
      const p = arc(k, HOME, ABOVE, 160);
      note = (
        <At x={p.x} y={p.y + 14 * pre} r={lerp(-4, 90, inOut(range(t, JUMP_AT + 0.1, OVER_AT)))} s={pop(t, SHOW_AT, 0.45)} sx={1 + 0.06 * pre} sy={1 - 0.1 * pre}>
          <Note w={NOTE_W} value={100} />
        </At>
      );
    } else {
      const y = lerp(ABOVE[1], BOX_TOP + NOTE_W / 2 + 20, easeIn(range(t, OVER_AT, IN_END)));
      note = (
        <ClipAbove bottom={BOX_TOP}>
          <At x={ABOVE[0]} y={y} r={90}>
            <Note w={NOTE_W} value={100} />
          </At>
        </ClipAbove>
      );
    }
  } else if (t >= RISE_AT) {
    if (t < BACK_AT) {
      const y = lerp(BOX_TOP + NOTE_W / 2 + 20, ABOVE[1], out(range(t, RISE_AT, BACK_AT)));
      note = (
        <ClipAbove bottom={BOX_TOP}>
          <At x={ABOVE[0]} y={y} r={90}>
            <Note w={NOTE_W} value={100} />
          </At>
        </ClipAbove>
      );
    } else {
      const p = arc(range(t, BACK_AT, BACK_END), ABOVE, HOME, 120);
      const [sx, sy] = squash(t, BACK_END, 0.08, 0.4);
      note = (
        <At x={p.x} y={p.y} r={lerp(90, -4, inOut(range(t, BACK_AT, BACK_END - 0.1)))} sx={sx} sy={sy}>
          <Note w={NOTE_W} value={100} />
        </At>
      );
    }
  }

  // 利息币
  const coinK = range(t, COIN_AT, COIN_END);
  const coinP = arc(coinK, [BOX[0], BOX_TOP - 40], COIN_POS, 260);
  const [csx, csy] = squash(t, COIN_END, 0.18, 0.45);

  return (
    <Stage>
      {/* 音效 */}
      <Sfx name="unlock" at={LOCK_AT} />
      {[0, 1, 2, 3].map((i) => (
        <Sfx key={i} name="tear" at={FLIP0 + i * FLIP_STEP} />
      ))}
      <Sfx name="unlock" at={UNLOCK_AT} />
      <Sfx name="coin" at={COIN_END} />

      <Header>定期</Header>

      {TERMS.map((label, i) => {
        const isPick = i === PICK;
        if (!isPick && park >= 1) return null;
        const x = isPick ? lerp(rowX(i), CAL[0], park) : rowX(i);
        const y = isPick ? lerp(560, CAL[1] - 270, park) : 560;
        const s = pop(t, 0.5 + i * 0.12, 0.45) * (isPick ? lerp(1, 0.72, park) : 1 - 0.3 * park);
        const press = isPick ? 1 - 0.08 * tapPress : 1;
        const on = picked && isPick;
        return (
          <At key={label} x={x} y={y} s={s * press} o={fade(t, 0.5 + i * 0.12, 0.15) * (isPick ? 1 : 1 - park)}>
            <div
              style={{
                width: CHIP_W,
                height: 116,
                borderRadius: 999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 54,
                fontWeight: 800,
                background: on ? C.dolphin : C.raised,
                color: on ? '#fff' : C.ink,
                border: `5px solid ${on ? C.dolphin : C.lineStrong}`,
                boxSizing: 'border-box',
                whiteSpace: 'nowrap',
              }}
            >
              {label}
            </div>
          </At>
        );
      })}

      {t >= SHOW_AT + 0.1 && (
        <At x={BOX[0]} y={BOX[1]} s={boxIn} sx={bsx} sy={bsy} origin="50% 100%">
          <Chest w={BOX_W} open={open} />
        </At>
      )}

      {note}

      {lockO > 0 && (
        <At x={BOX[0]} y={BOX[1] + 10 - (1 - lockDrop) * 120 + lockFall * 220} sx={lsx} sy={lsy} o={lockO} r={lockFall * 25}>
          <Padlock w={110} shackle={lockOpen} />
        </At>
      )}

      {t >= CAL_AT && (
        <At x={CAL[0]} y={CAL[1]} s={pop(t, CAL_AT, 0.5)}>
          <DeskCalendar w={380} pos={calPos} pages={PAGES} />
        </At>
      )}

      {t >= COIN_AT && (
        <At x={coinP.x} y={coinP.y} sx={csx} sy={csy} s={lerp(0.6, 1, out(coinK))}>
          <Coin d={110} glow={fade(t, COIN_END - 0.1, 0.4)} />
        </At>
      )}
      {t >= COIN_END + 0.2 && (
        <At x={COIN_POS[0]} y={COIN_POS[1] - 140} s={pop(t, COIN_END + 0.2, 0.45)}>
          <Pill color={C.coinInk} bg={C.coinSoft} size={42} pad={28}>
            利息比活期多
          </Pill>
        </At>
      )}
    </Stage>
  );
};
