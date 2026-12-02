// 利息：黑底大字“利息”开场 → 100 HTB 存放一周 → 旁边多出 +2 HTB → 102 HTB，每周 2%。
// 脚本第六节“利息”：黑底大字：利息；动画：100 HTB 存放一周，旁边增加 2 HTB。

import {arc, back, fade, inOut, lerp, out, pop, range, roll, squash} from '../lib/math';
import {Account, At, Card, mix, Pill} from '../lib/parts';
import {Sfx} from '../lib/sfx';
import {Stage, useTime} from '../lib/Stage';
import {C} from '../lib/theme';

export const INTEREST_SECONDS = 12;

const DAYS = ['一', '二', '三', '四', '五', '六', '日'];
// 两张卡同宽同高（CARD_W×CARD_H），整体放大 K 倍，左右对称排开
const CARD_W = 740;
const CARD_H = 300;
const K = 1.1;
const ACC: [number, number] = [960 - (CARD_W * K) / 2 - 20, 560];
const WEEK: [number, number] = [960 + (CARD_W * K) / 2 + 20, 560];
const DAY0 = 3.9; // 第一天亮起
const DAY_STEP = 0.5;
const PLUS_AT = DAY0 + DAY_STEP * 7 + 0.15; // +2 HTB 弹出
const FLY_AT = PLUS_AT + 0.75; // 飞向账户
const LAND_AT = FLY_AT + 0.6;

export const Interest = () => {
  const t = useTime();

  // 开场：黑底大字，慢慢推近；然后底色转亮，“利息”缩到顶上当标题
  const toLight = inOut(range(t, 2.3, 3.1));
  const push = lerp(1, 1.04, inOut(range(t, 0.5, 2.3)));
  const titleY = lerp(540, 150, toLight);
  const titleS = lerp(push, 0.36, toLight);
  const bg = mix('#000000', C.surface, toLight);
  const titleColor = mix('#ffffff', C.ink, toLight);

  // 存款卡与一周日历
  const accIn = pop(t, 3.0, 0.55);
  const weekIn = pop(t, 3.25, 0.55);
  const daysDone = (t - DAY0) / DAY_STEP; // 已经亮了几天（可为小数）
  const barK = range(t, DAY0, DAY0 + DAY_STEP * 7);

  // +2 HTB：从日历末端弹出，沿弧线飞进存款数字
  const plusS = pop(t, PLUS_AT, 0.5);
  const fly = range(t, FLY_AT, LAND_AT);
  const plusPos = arc(fly, [WEEK[0] + 300, WEEK[1] - 250], [ACC[0] + 40, ACC[1] + 30], 160);
  const plusO = t < LAND_AT ? 1 : 1 - range(t, LAND_AT, LAND_AT + 0.12);
  const value = roll(t, LAND_AT, 0.6, 100, 102);
  const [sx, sy] = squash(t, LAND_AT, 0.06, 0.55);

  const rateIn = pop(t, LAND_AT + 0.9, 0.55);

  return (
    <Stage bg={bg}>
      {/* 音效 */}
      <Sfx name="coin" at={PLUS_AT} />

      <At x={960} y={titleY} s={titleS}>
        <div style={{fontSize: 280, fontWeight: 900, color: titleColor, whiteSpace: 'nowrap', letterSpacing: '0.04em'}}>利息</div>
      </At>

      {t >= 3.0 && (
        <At x={ACC[0]} y={ACC[1]} s={accIn * K} sx={sx} sy={sy} o={fade(t, 3.0, 0.2)}>
          <Account value={value} label="存在银行" w={CARD_W} h={CARD_H} />
        </At>
      )}

      {t >= 3.25 && (
        <At x={WEEK[0]} y={WEEK[1]} s={weekIn * K} o={fade(t, 3.25, 0.2)}>
          <Card w={CARD_W} h={CARD_H} style={{padding: '34px 46px'}}>
            <div style={{fontSize: 36, fontWeight: 600, color: C.inkMuted, lineHeight: '48px'}}>存放一周</div>
            <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 28}}>
              {DAYS.map((d, i) => {
                const k = daysDone - i; // >0 表示这一天已经过去
                const on = k > 0;
                const s = on ? back(range(k, 0, 0.9), 2.2) : 1;
                return (
                  <div
                    key={d}
                    style={{
                      width: 82,
                      height: 82,
                      borderRadius: 999,
                      background: on ? C.dolphin : C.cloud100,
                      color: on ? '#fff' : C.inkMuted,
                      fontSize: 38,
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transform: `scale(${s})`,
                    }}
                  >
                    {d}
                  </div>
                );
              })}
            </div>
            <div style={{marginTop: 34, height: 14, borderRadius: 999, background: C.cloud100, overflow: 'hidden'}}>
              <div style={{width: `${barK * 100}%`, height: '100%', borderRadius: 999, background: C.dolphin}} />
            </div>
          </Card>
        </At>
      )}

      {t >= PLUS_AT && plusO > 0 && (
        <At
          x={fly > 0 ? plusPos.x : WEEK[0] + 300}
          y={fly > 0 ? plusPos.y : WEEK[1] - 250}
          s={plusS * lerp(1, 0.7, out(fly))}
          o={plusO}
          z={5}
        >
          <Pill color={C.coinInk} bg={C.coinSoft} size={60} pad={36}>
            +2 HTB
          </Pill>
        </At>
      )}

      {t >= LAND_AT + 0.9 && (
        <At x={ACC[0]} y={ACC[1] + 270} s={rateIn}>
          <Pill color={C.dolphinDeep} bg={C.cloud100} size={52} pad={40}>
            利率 每周 2%
          </Pill>
        </At>
      )}
    </Stage>
  );
};
