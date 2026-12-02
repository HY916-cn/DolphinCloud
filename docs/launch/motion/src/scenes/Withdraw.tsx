// 取钱：账户里的数字减少，一张海豚币从投币口出来，回到手里。
// 脚本第四节“取钱”：动画：账户里的数字减少，海豚币从储蓄盒回到手中。

import {arc, fade, inOut, lerp, out, pop, range, roll, squash} from '../lib/math';
import {Account, At, ClipAbove, Header, Note, Pill} from '../lib/parts';
import {Sfx} from '../lib/sfx';
import {Stage, useTime} from '../lib/Stage';
import {C} from '../lib/theme';

export const WITHDRAW_SECONDS = 5.5;

const NOTE_W = 260;
const ACC: [number, number] = [660, 690];
const ACC_H = 300;
const SLOT_Y = ACC[1] - ACC_H / 2;
const ABOVE: [number, number] = [ACC[0], SLOT_Y - NOTE_W / 2 - 30];
const END: [number, number] = [1440, 690];
const MINUS_AT = 0.7;
const RISE_AT = 1.5;
const RISE_END = 1.9;
const FLY_END = 2.75;

export const Withdraw = () => {
  const t = useTime();

  const value = roll(t, MINUS_AT + 0.1, 0.6, 130, 120);
  const [asx, asy] = squash(t, MINUS_AT + 0.1, 0.05, 0.45);
  const glow = Math.sin(Math.PI * range(t, RISE_AT - 0.1, RISE_END + 0.3));

  const rise = out(range(t, RISE_AT, RISE_END));
  const k = range(t, RISE_END, FLY_END);
  const p = arc(k, ABOVE, END, 60);
  const r = lerp(90, -4, inOut(range(t, RISE_END, FLY_END - 0.1)));
  const [nsx, nsy] = squash(t, FLY_END, 0.1, 0.45);
  const rising = t < RISE_END;

  const note = (
    <At x={rising ? ABOVE[0] : p.x} y={rising ? lerp(SLOT_Y + NOTE_W / 2 + 20, ABOVE[1], rise) : p.y} r={r} sx={nsx} sy={nsy}>
      <Note w={NOTE_W} value={10} />
    </At>
  );

  return (
    <Stage>
      {/* 音效 */}
      <Sfx name="tick" at={MINUS_AT + 0.1} />
      <Sfx name="swish" at={RISE_AT} />
      <Sfx name="coin" at={FLY_END} />

      <Header>取钱</Header>

      <At x={ACC[0]} y={ACC[1]} sx={asx} sy={asy} origin="50% 100%">
        <Account value={value} w={680} h={ACC_H} slot slotGlow={glow} />
      </At>

      {t >= MINUS_AT && (
        <At x={ACC[0]} y={ACC[1] + ACC_H / 2 + 90} s={pop(t, MINUS_AT, 0.45)} o={fade(t, MINUS_AT, 0.15)}>
          <Pill color={C.grapeInk} bg={C.grapeSoft} size={52} pad={34}>
            −10 HTB
          </Pill>
        </At>
      )}

      {t >= RISE_AT && (rising ? <ClipAbove bottom={SLOT_Y}>{note}</ClipAbove> : note)}
    </Stage>
  );
};
