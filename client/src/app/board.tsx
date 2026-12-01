import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Fullscreen, Icon } from '@/components';
import {
  boardView, clockFace, roll, tickerItems, type Cell, type PublicRates, type Roll,
} from '@/lib/public';
import { call } from '@/lib/rpc';

const Bone = () => <span className="dc-skeleton" aria-hidden />;
// What period a tile's numbers cover: 本周 (活期, 贷款, 定期) or 今天 (理财: each product's latest rate).
const When = ({ children }: { children: string }) => <span className="dc-board-when">{children}</span>;
// A number with its % in small type; a skeleton before the first read.
const Num = ({ c }: { c?: Cell }) => (c ? <>{c.text}{c.pct && <small>%</small>}</> : <Bone />);
// One row of a list: the name, then the number, red or green when signed.
function Row({ name, c, current }: { name: ReactNode; c?: Cell; current?: boolean }) {
  return (
    <div className={current ? 'is-current' : undefined}>
      <dt>{name}</dt><dd className={c?.trend ? `dc-pl ${c.trend}` : undefined}><Num c={c} /></dd>
    </div>
  );
}
// Before the first read: as many rows as there will be, 活期 first among 存款.
const rows = (n: number, current = false) => Array.from({ length: n }, (_, i) => <Row key={i} name={<Bone />} current={current && !i} />);
// The person-made events that hold 自动滚动 for 30 s.
const EVENTS = ['pointerdown', 'wheel', 'keydown', 'touchstart'] as const;

// 竖屏或窄窗口 (wide no more than high): one column, no 行情条; follows the window as it turns.
function useStanding() {
  const [standing, setStanding] = useState(() => matchMedia('(max-aspect-ratio: 1 / 1)').matches);
  useEffect(() => {
    const q = matchMedia('(max-aspect-ratio: 1 / 1)');
    const on = () => setStanding(q.matches);
    on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return standing;
}

// 自动滚动 (RateBoard): when the board is taller than the screen, scroll `board` down and back up in a loop, at 6 --u a
// second; anyone touching, clicking, wheeling or typing pauses it 30 s, and it goes on from there. It does not move
// with 减少动态效果. Reading the rates again does not restart it: it starts when `ready` (after the first read,
// standing up) and stops when the board turns sideways.
function useAutoScroll(board: RefObject<HTMLDivElement | null>, ready: boolean) {
  useEffect(() => {
    const el = board.current;
    if (!ready || !el) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let r: Roll = { phase: 'top', since: performance.now(), pos: 0 };
    let pausedUntil = 0;
    let frame = 0;
    const pause = () => { pausedUntil = performance.now() + 30_000; };
    EVENTS.forEach((e) => addEventListener(e, pause, { capture: true, passive: true }));
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (still.matches || now < pausedUntil) {
        // Afterwards it goes on down from wherever the board was left.
        r = { phase: 'top', since: now - 5_000, pos: el.scrollTop };
        return;
      }
      // --u is the gap of the board's body halved (calc(2 * var(--u))).
      const u = parseFloat(getComputedStyle(el.querySelector('.dc-board-body')!).rowGap) / 2;
      const next = roll(r, now, el.scrollHeight - el.clientHeight, 6 * u, el.scrollTop);
      if (next.phase === 'up' && r.phase !== 'up') el.scrollTo({ top: 0, behavior: 'smooth' });
      else if (next.phase === 'down' || (next.phase === 'bottom' && r.phase === 'down')) el.scrollTop = Math.round(next.pos);
      r = next;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      EVENTS.forEach((e) => removeEventListener(e, pause, { capture: true }));
    };
  }, [board, ready]);
}

// 利率看板 (/board, design system RateBoard): this week's rates and today's 理财 on a big screen, no sign-in; sideways
// every rate on one page, 存款, 贷款 and 理财 side by side over a 行情条 that the CSS scrolls; standing up the three in one
// column that scrolls itself. Read every 60 seconds, the last numbers kept while it cannot connect.
export default function Board() {
  const rates = useQuery({
    queryKey: ['public-rates'],
    queryFn: async () => boardView(await call<PublicRates>('public_rates', {})),
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    staleTime: 0,
  });
  const d = rates.data;
  const at = clockFace(rates.dataUpdatedAt).time;
  const status = !rates.isError ? (d ? `更新于 ${at}` : '') : d ? `暂时连不上，显示的是 ${at.slice(0, 5)} 的数据` : '暂时连不上';
  const board = useRef<HTMLDivElement>(null);
  const standing = useStanding();
  useAutoScroll(board, !!d && standing);
  const failed = !d && rates.isError;
  // The 行情条 holds its items twice, so that moving by one copy joins up.
  const ticker = d ? tickerItems(d) : [];

  return (
    <div className="dc-board" ref={board}>
      <div className="dc-board-stage">
        <div className="dc-board-body">
          <header className="dc-board-head">
            <img src="/logo.png" alt="海豚云标志" />
            <h1 className="dc-board-title">海豚银行 · 利率<span className="dc-board-when">实时</span></h1>
            <span className={`dc-board-status ${rates.isError ? 'is-danger' : ''}`} role="status">
              {rates.isError && <Icon name="warning" />}{status}
            </span>
            <Fullscreen />
          </header>
          {failed ? <p className="dc-board-wait">暂时连不上，正在重试</p> : (
            <div className="dc-board-grid" aria-busy={!d}>
              <section className="dc-board-panel is-savings" aria-label="存款周利率">
                <h2>存款<When>本周</When></h2>
                <dl className="dc-board-list">
                  {d ? <>
                    <Row name="活期" c={d.current} current />
                    {d.terms.map((t) => <Row key={t.label} name={t.label} c={t.cell} />)}
                  </> : rows(6, true)}
                </dl>
              </section>
              <section className="dc-board-panel is-loan" aria-label="贷款周利率">
                <h2>贷款<When>本周</When></h2>
                {d?.flat ? <p className="dc-board-hero"><Num c={d.loans[0]?.cell} /></p>
                  : <dl className="dc-board-list">{d ? d.loans.map((l) => <Row key={l.label} name={l.label} c={l.cell} />) : rows(4)}</dl>}
              </section>
              <section className="dc-board-panel is-wealth" aria-label="理财各品种今天的收益率">
                <h2>理财<When>今天</When></h2>
                <dl className="dc-board-list">
                  {d ? d.wealth.map((w) => <Row key={w.key} name={<>{w.name}{w.day && <small className="dc-board-day">{w.day}</small>}</>} c={w.cell} />)
                    : rows(6)}
                </dl>
              </section>
            </div>
          )}
          {d && (
            <div className="dc-board-ticker" aria-hidden>
              <div className="dc-board-ticker-track">
                {[0, 1].flatMap((copy) => ticker.map((t, i) => (
                  <span key={`${copy}-${i}`}>{t.name}<b className={t.trend ? `dc-pl ${t.trend}` : undefined}>{t.text}</b></span>
                )))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
