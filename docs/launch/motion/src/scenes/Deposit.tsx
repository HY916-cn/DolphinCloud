// 存钱：一张海豚币飞进账户卡顶上的投币口，账户里的数字加 10。
// 脚本第四节“存钱”：动画：一张海豚币飞进储蓄盒，账户里的数字加 10。

import {anticipate, arc, easeIn, fade, inOut, lerp, pop, range, roll, squash} from '../lib/math';
import {Account, At, ClipAbove, Header, Note, Pill} from '../lib/parts';
import {Sfx} from '../lib/sfx';
import {Stage, useTime} from '../lib/Stage';
import {C} from '../lib/theme';

export const DEPOSIT_SECONDS = 6;

const NOTE_W = 260;
const START: [number, number] = [480, 690];
const ACC: [number, number] = [1260, 690];
const ACC_H = 300;
const SLOT_Y = ACC[1] - ACC_H / 2; // 投币口（卡片顶边）
const ABOVE: [number, number] = [ACC[0], SLOT_Y - NOTE_W / 2 - 30]; // 竖起来停在投币口正上方
const JUMP_AT = 0.85;
const OVER_AT = 1.7;
const IN_AT = 1.75;
const IN_END = 2.1;

export const Deposit = () => {
  const t = useTime();

  const pre = anticipate(t, JUMP_AT, 0.25);
  const k = range(t, JUMP_AT, OVER_AT);
  const p = arc(k, START, ABOVE, 160);
  const r = lerp(-4, 90, inOut(range(t, JUMP_AT + 0.1, OVER_AT)));
  const inK = easeIn(range(t, IN_AT, IN_END));
  const inserting = t >= IN_AT;
  const noteY = inserting ? lerp(ABOVE[1], SLOT_Y + NOTE_W / 2 + 20, inK) : p.y + 14 * pre;

  const glow = Math.sin(Math.PI * range(t, IN_AT + 0.05, IN_END + 0.5));
  const [sx, sy] = squash(t, IN_END, 0.05, 0.5);
  const value = roll(t, IN_END, 0.6, 120, 130);

  const note = (
    <At x={inserting ? ABOVE[0] : p.x} y={noteY} r={r} sx={1 + 0.06 * pre} sy={1 - 0.1 * pre}>
      <Note w={NOTE_W} value={10} />
    </At>
  );

  return (
    <Stage>
      {/* 音效 */}
      <Sfx name="swish" at={JUMP_AT} />
      <Sfx name="coin-slot" at={IN_AT + 0.1} />
      <Sfx name="tick" at={IN_END} />

      <Header>存钱</Header>

      <At x={ACC[0]} y={ACC[1]} sx={sx} sy={sy} origin="50% 100%">
        <Account value={value} w={680} h={ACC_H} slot slotGlow={glow} />
      </At>

      {t < IN_END && (inserting ? <ClipAbove bottom={SLOT_Y}>{note}</ClipAbove> : note)}

      {t >= IN_END + 0.2 && (
        <At x={ACC[0]} y={ACC[1] + ACC_H / 2 + 90} s={pop(t, IN_END + 0.2, 0.45)} o={fade(t, IN_END + 0.2, 0.15)}>
          <Pill color={C.seaInk} bg={C.seaSoft} size={52} pad={34}>
            +10 HTB
          </Pill>
        </At>
      )}
    </Stage>
  );
};

