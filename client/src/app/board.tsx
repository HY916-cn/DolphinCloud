import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Fullscreen, Icon } from '@/components';
import {
  BOARD_PAGES, boardView, clockFace, roll, SLIDE_STAY, slideHold, slideOn, slidesFrom, slideTo, type Cell, type PublicRates, type Roll, type Slides,
} from '@/lib/public';
import { call } from '@/lib/rpc';

const Bone = () => <span className="dc-skeleton" aria-hidden />;
// What period a tile's numbers cover: 本周 (活期, 贷款, 定期) or 今天 (理财: each product's latest rate).
const When = ({ children }: { children: string }) => <span className="dc-board-when">{children}</span>;
// A number with its % in small type; a skeleton before the first read.
const Num = ({ c }: { c?: Cell }) => (c ? <>{c.text}{c.pct && <small>%</small>}</> : <Bone />);
// One row of a list: the name, then the number, red or green when signed.
function Row({ name, c }: { name: ReactNode; c?: Cell }) {
  return <div><dt>{name}</dt><dd className={c?.trend ? `dc-pl ${c.trend}` : undefined}><Num c={c} /></dd></div>;
}
const rows = (n: number) => Array.from({ length: n }, (_, i) => <Row key={i} name={<Bone />} />);
// 理财 before the first read: the six products.
const WEALTH_ROWS = 6;
// The person-made events that hold 轮播 and 自动滚动 for 30 s.
const EVENTS = ['pointerdown', 'wheel', 'keydown', 'touchstart'] as const;

// 竖屏或窄窗口 (wide no more than high): one column, no 轮播; follows the window as it turns.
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

// 轮播 (RateBoard): the page showing, turned every 10 s while `going` (sideways, after the first read); a person
// touching, clicking, wheeling or typing holds it 30 s. Reading the rates again changes neither the page nor the timing.
// 减少动态效果 only takes the fade out, in the CSS.
function useSlides(going: boolean) {
  // Before the first read it stays on 存款.
  const [slides, setSlides] = useState<Slides>(() => slidesFrom(Date.now()));
  useEffect(() => {
    if (!going) return;
    // Starts (or, turned sideways again, goes on) from the page showing, which stays its 10 s.
    const start = () => setSlides((s) => ({ page: s.page, at: Date.now() + SLIDE_STAY }));
    start();
    const hold = () => setSlides((s) => slideHold(s, Date.now()));
    EVENTS.forEach((e) => addEventListener(e, hold, { capture: true, passive: true }));
    return () => EVENTS.forEach((e) => removeEventListener(e, hold, { capture: true }));
  }, [going]);
  useEffect(() => {
    if (!going) return;
    const t = setTimeout(() => setSlides((s) => slideOn(s, Date.now())), Math.max(0, slides.at - Date.now()));
    return () => clearTimeout(t);
  }, [going, slides]);
  return [slides.page, (page: number) => setSlides(slideTo(page, Date.now()))] as const;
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
// three pages in turn (存款, 贷款, 理财), standing up all of them in one column that scrolls itself. Read every 60
// seconds, the last numbers kept while it cannot connect.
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
  const [page, show] = useSlides(!!d && !standing);
  const failed = !d && rates.isError;
  // Sideways each page is a slide of the 轮播, the ones not showing kept from reading and focus; standing up all show.
  const slide = (i: number, extra = '') => ({
    className: `dc-board-slide ${extra} ${standing || i === page ? 'is-active' : ''}`,
    ...(!standing && {
      role: 'group', 'aria-roledescription': '页', 'aria-label': `${BOARD_PAGES[i]}，第 ${i + 1} 页，共 ${BOARD_PAGES.length} 页`,
      ...(i !== page && { inert: true, 'aria-hidden': true }),
    }),
  });

  return (
    <div className="dc-board" ref={board}>
      <div className="dc-board-stage">
        <div className="dc-board-body">
          <header className="dc-board-head">
            <img src="/logo.png" alt="海豚云标志" />
            <h1 className="dc-board-title">海豚银行 · 利率<span className="dc-board-when">实时</span></h1>
            {!failed && (
              <nav className="dc-board-pager" aria-label="页面">
                {BOARD_PAGES.map((name, i) => (
                  <button key={name} type="button" aria-current={i === page ? 'true' : undefined} onClick={() => show(i)}>{name}</button>
                ))}
              </nav>
            )}
            <span className={`dc-board-status ${rates.isError ? 'is-danger' : ''}`} role="status">
              {rates.isError && <Icon name="warning" />}{status}
            </span>
            <Fullscreen />
          </header>
          {failed ? <div className="dc-board-slides"><p className="dc-board-wait">暂时连不上，正在重试</p></div> : (
            <div className="dc-board-slides" aria-busy={!d} {...(!standing && { 'aria-roledescription': '轮播', 'aria-label': '利率' })}>
              <section {...slide(0, 'is-savings')}>
                <section className="dc-board-panel is-current" aria-label="活期周利率">
                  <h2>活期<When>本周</When></h2>
                  <p className="dc-board-hero"><Num c={d?.current} /></p>
                </section>
                <section className="dc-board-panel is-term" aria-label="定期周利率">
                  <h2>定期<When>本周</When></h2>
                  <dl className="dc-board-list">{d ? d.terms.map((t) => <Row key={t.label} name={t.label} c={t.cell} />) : rows(5)}</dl>
                </section>
              </section>
              <section {...slide(1)}>
                <section className="dc-board-panel is-loan" aria-label="贷款周利率">
                  <h2>贷款<When>本周</When></h2>
                  {d?.flat ? <p className="dc-board-hero"><Num c={d.loans[0]?.cell} /></p>
                    : <dl className="dc-board-list is-grid">{d ? d.loans.map((l) => <Row key={l.label} name={l.label} c={l.cell} />) : rows(4)}</dl>}
                </section>
              </section>
              <section {...slide(2)}>
                <section className="dc-board-panel is-wealth" aria-label="理财各品种今天的收益率">
                  <h2>理财<When>今天</When></h2>
                  <dl className="dc-board-list is-cols">
                    {d ? d.wealth.map((w) => <Row key={w.key} name={<>{w.name}{w.day && <small className="dc-board-day">{w.day}</small>}</>} c={w.cell} />)
                      : rows(WEALTH_ROWS)}
                  </dl>
                </section>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
