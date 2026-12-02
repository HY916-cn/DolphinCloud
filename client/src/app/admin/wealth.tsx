import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ConfirmSheet, DatePicker, Desk, Icon, ListLoading, Notice, today, Toast } from '@/components';
import { AppError, explain } from '@/lib/errors';
import { formatAmount, formatCenti, shiftDay } from '@/lib/format';
import { call } from '@/lib/rpc';
import { useMe } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { monthDay } from '@/lib/term';
import {
  closeText, corrected, dayName, gain, holdingName, liquidationNav, missingText, nav4, parseChange, parseClose, plClass, prevCloseOf, shortRate, signedPct, type Holding, type OverviewDay, type OverviewProduct,
  type WealthOverview,
} from '@/lib/wealth';

const enter = (i: number) => ({ '--i': i }) as React.CSSProperties;
const PAGE = 30;
const HELD = 50; // open holdings a page
// The last weekday before today, for 登记 with nothing waiting.
function lastWeekday(now: string) {
  let d = shiftDay(now, -1);
  while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = shiftDay(d, -1);
  return d;
}
// The change entered, as the confirmation says it: −0.80%, +1.2345%.
const entered = (n: number) => (Math.round(n * 10_000) % 100 ? `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}%` : signedPct(n));
const pl = (r: number | null, bold = false) => (r == null ? '—' : <span className={`dc-pl ${plClass(r)}`}>{bold ? <b>{signedPct(r)}</b> : signedPct(r)}</span>);
type Open = Pick<Holding, 'id' | 'product' | 'principal' | 'buy_nav' | 'value_centi' | 'weeks' | 'tier_name' | 'multiplier' | 'leverage' | 'borrowed' | 'loan_rate' | 'interest_centi'> & {
  student_no: string; opened_on: string; students: { name: string } | null;
};

// What correct_wealth_day answers: the day as corrected, the next day recorded when its change followed, the first day
// whose net value changed (null: none did), and each net value worked out again, oldest first.
type Correction = {
  day: { day: string; close: number | null; change: number | null }; next: { day: string; change: number | null } | null;
  nav_day: string | null; navs: { day: string; nav: number; old_nav: number | null }[];
};
type Correcting = { product: OverviewProduct; d: OverviewDay; inferred: boolean; prev: number | null };

// 理财 (PHASE-2.md §10.10, §16.2; design system Invest 后台「理财」页): the days still to enter, each product's net value
// and what is held in it, every calendar day of one product (30 days at a time), and the open holdings. Only the bank
// admin enters a day's change by hand (登记行情) and corrects a day already counted (更正); the accountant and the
// president read.
export default function Wealth() {
  const me = useMe().data!;
  const admin = me.roles.includes('teacher');
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<string | null>(null);
  const [entering, setEntering] = useState<{ product: string; day: string } | null>(null);
  const [correcting, setCorrecting] = useState<Correcting | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const overview = useInfiniteQuery({
    queryKey: ['wealth-overview'],
    initialPageParam: null as string | null,
    // Days before a product's first net value are all `none`: once every product has reached them there is no more.
    getNextPageParam: (last: WealthOverview) => {
      const days = last.products[0]?.days ?? [];
      return days.length === PAGE && last.products.some((p) => p.days.at(-1)?.status !== 'none') ? days.at(-1)!.day : undefined;
    },
    queryFn: ({ pageParam }) => call<WealthOverview>('wealth_overview', { p_before: pageParam, p_limit: PAGE }),
  });
  // The open holdings, latest bought first, 50 at a time, with how many there are in all.
  const holdings = useInfiniteQuery({
    queryKey: ['wealth-open'],
    initialPageParam: 0,
    getNextPageParam: (last: { rows: Open[]; count: number }, pages) => {
      const read = pages.reduce((n, p) => n + p.rows.length, 0);
      return last.rows.length === HELD && read < last.count ? read : undefined;
    },
    queryFn: async ({ pageParam }) => {
      const { data, error, count } = await supabase.from('wealth_holdings')
        .select('id,student_no,product,principal,buy_nav,value_centi,opened_on,weeks,tier_name,multiplier,leverage,borrowed,loan_rate,interest_centi,students(name)', { count: 'exact' })
        .eq('status', 'open').order('opened_on', { ascending: false }).order('student_no').order('id')
        .range(pageParam, pageParam + HELD - 1);
      if (error) throw error;
      return { rows: data as unknown as Open[], count: count ?? 0 };
    },
  });
  const held = holdings.data?.pages.flatMap((p) => p.rows);
  const heldCount = holdings.data?.pages.at(-1)?.count ?? 0;
  const o = overview.data?.pages[0];
  const now = today();
  const products = o?.products ?? [];
  const current = products.find((p) => p.key === tab) ?? products.find((p) => p.missing.length) ?? products[0];
  // Days before a product's first net value (`none`) have nothing to show.
  const days = overview.data?.pages.flatMap((page) => page.products.find((p) => p.key === current?.key)?.days ?? []).filter((d) => d.status !== 'none') ?? [];
  const missing = missingText(products);
  const nameOf = (key: string) => products.find((p) => p.key === key)?.name ?? key;
  const start = (p: OverviewProduct) => setEntering({ product: p.key, day: p.missing[0] ?? lastWeekday(now) });

  function done(product: string, day: string) {
    setEntering(null);
    setToast(`已登记${nameOf(product)} ${monthDay(day)} 的行情`);
    queryClient.invalidateQueries({ queryKey: ['wealth-overview'] });
    queryClient.invalidateQueries({ queryKey: ['wealth-open'] });
  }

  return (
    <Desk title="理财">
      {overview.isError ? <Notice tone="danger" title="暂时无法读取理财">请检查网络后刷新页面。</Notice> : !o ? <ListLoading rows={6} label="正在加载理财" /> : (
        <>
          {missing.count > 0 && (
            <Notice title={`有 ${missing.count} 天的行情还没有取到：${missing.text}。`} icon="warning">
              这些品种的净值先停在前一天，取到或登记后自动补上。
            </Notice>
          )}
          <section className="dc-card dc-stack dc-enter" aria-label="品种">
            <p className="dc-list-title">品种</p>
            <div className="dc-table-scroll">
              <table className="dc-table" aria-label="理财品种">
                <thead><tr>
                  <th scope="col">品种</th><th scope="col" className="n">当前净值</th><th scope="col">净值日期</th><th scope="col" className="n">涨跌</th>
                  <th scope="col" className="n">持有笔数</th><th scope="col" className="n">本金 HTB</th><th scope="col" className="n">借来的 HTB</th>
                  <th scope="col" className="n">累计利息 HTB</th><th scope="col" className="n">现值 HTB</th>
                </tr></thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.key}>
                      <td>{p.name}</td><td className="n">{p.nav == null ? '—' : p.nav.toFixed(6)}</td>
                      <td>{p.nav_day ? dayName(p.nav_day, now) : '—'}{p.waiting && <> <span className="dc-tag dc-tag-pending">待登记</span></>}</td>
                      <td className="n">{pl(p.change)}</td><td className="n">{p.count}</td>
                      <td className="n">{formatAmount(p.principal)}</td><td className="n">{formatAmount(p.borrowed)}</td>
                      <td className="n">{formatCenti(p.interest_centi)}</td><td className="n">{formatCenti(p.value_centi)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr>
                  <td>合计</td><td /><td /><td /><td className="n">{o.open.count}</td>
                  <td className="n">{formatAmount(o.open.principal)}</td><td className="n">{formatAmount(o.open.borrowed)}</td>
                  <td className="n">{formatCenti(o.open.interest_centi)}</td><td className="n">{formatCenti(o.open.value_centi)}</td>
                </tr></tfoot>
              </table>
            </div>
            {o.term.count > 0 && (
              <p className="dc-caption">
                另有按期限买入的理财 {o.term.count} 笔，本金 {formatAmount(o.term.principal)} HTB，现在值 {formatCenti(o.term.value_centi)} HTB，到期自动转回活期。
              </p>
            )}
          </section>
        </>
      )}

      {o && current && (
        <section className="dc-card dc-stack dc-enter" aria-label="每日行情" style={enter(1)}>
          <h2 className="heading">每日行情</h2>
          <div className="dc-tabs" role="tablist" aria-label="品种">
            {products.map((p) => (
              <button key={p.key} id={`wealth-tab-${p.key}`} className="dc-tabs-item" role="tab" type="button" aria-selected={p.key === current.key}
                aria-controls="wealth-days" onClick={() => setTab(p.key)}>{p.name}</button>
            ))}
          </div>
          {current.inferred.length > 0 && (
            <p className="dc-caption">
              最近 30 天有 {current.inferred.length} 个工作日按休市计入：{current.inferred.map(monthDay).join('、')}。真正的节假日也在其中，其余的请核对行情。
            </p>
          )}
          <div id="wealth-days" role="tabpanel" aria-labelledby={`wealth-tab-${current.key}`} className="dc-table-scroll">
            <table className="dc-table" aria-label={`每日行情 · ${current.name}`}>
              <thead><tr>
                <th scope="col">日期</th><th scope="col" className="n">收盘价</th><th scope="col" className="n">行情涨跌</th>
                <th scope="col" className="n">当天收益率</th><th scope="col" className="n">净值</th><th scope="col">来源</th>
                {admin && <th scope="col"><span className="dc-sr-only">操作</span></th>}
              </tr></thead>
              <tbody>
                {days.map((d) => {
                  const inferred = d.status === 'closed' && current.inferred.includes(d.day);
                  return (
                    <DayRow key={d.day} d={d} cap={o.params.cap} inferred={inferred} admin={admin}
                      onEnter={() => setEntering({ product: current.key, day: d.day })}
                      onCorrect={() => setCorrecting({ product: current, d, inferred, prev: prevCloseOf(days, d.day) })} />
                  );
                })}
              </tbody>
            </table>
          </div>
          {overview.isFetchingNextPage && <ListLoading rows={2} label="正在加载每日行情" />}
          {overview.hasNextPage && !overview.isFetchingNextPage && (
            <button className="dc-btn dc-btn-secondary dc-btn-sm" type="button" onClick={() => overview.fetchNextPage()}>加载更多</button>
          )}
        </section>
      )}

      <section className="dc-card dc-stack dc-enter" aria-label="持有中的理财" style={enter(2)}>
        <h2 className="heading">持有中的理财{held && heldCount > 0 && ` · ${formatAmount(heldCount)} 笔`}</h2>
        {holdings.isError ? <Notice tone="danger" title="暂时无法读取持有中的理财">请检查网络后刷新页面。</Notice>
          : !held || !o ? <ListLoading rows={3} label="正在加载持有中的理财" />
          : !held.length ? <p className="dc-caption">没有持有中的理财。</p> : (
            <div className="dc-table-scroll">
              <table className="dc-table" aria-label="持有中的理财">
                <thead><tr>
                  <th scope="col">学生</th><th scope="col">品种</th><th scope="col" className="n">倍数</th><th scope="col" className="n">本金</th>
                  <th scope="col" className="n">借来的</th><th scope="col" className="n">周利率</th><th scope="col" className="n">累计利息</th>
                  <th scope="col" className="n">买入净值</th><th scope="col" className="n">平仓净值</th>
                  <th scope="col" className="n">现值</th><th scope="col" className="n">盈亏</th><th scope="col">买入日</th>
                </tr></thead>
                <tbody>
                  {held.map((h) => {
                    const g = gain(h.value_centi - 100 * h.principal);
                    // 杠杆 (§10.10): 1 倍 has nothing borrowed, so its columns say —; 平仓净值 with the interest so far.
                    const lev = h.leverage > 1;
                    const liq = lev && h.buy_nav != null ? liquidationNav(h.buy_nav, h.leverage, h.principal, h.interest_centi) : null;
                    return (
                      <tr key={h.id}>
                        <td>{h.students?.name} · {h.student_no}</td><td>{holdingName({ ...h, name: nameOf(h.product) })}</td>
                        <td className="n">{lev ? `${h.leverage} 倍` : '—'}</td><td className="n">{formatAmount(h.principal)} HTB</td>
                        <td className="n">{lev ? `${formatAmount(h.borrowed)} HTB` : '—'}</td>
                        <td className="n">{lev && h.loan_rate != null ? shortRate(h.loan_rate) : '—'}</td>
                        <td className="n">{lev ? `${formatCenti(h.interest_centi)} HTB` : '—'}</td>
                        <td className="n">{h.buy_nav == null ? '—' : nav4(h.buy_nav)}</td><td className="n">{liq == null ? '—' : nav4(liq)}</td>
                        <td className="n">{formatCenti(h.value_centi)} HTB</td>
                        <td className="n">{g.cls ? <span className={`dc-pl ${g.cls}`}>{g.text}</span> : g.text}</td><td>{monthDay(h.opened_on)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        {holdings.isFetchingNextPage && <ListLoading rows={2} label="正在加载持有中的理财" />}
        {holdings.hasNextPage && !holdings.isFetchingNextPage && (
          <div className="dc-load-more">
            <button className="dc-btn dc-btn-secondary dc-btn-sm" type="button" onClick={() => holdings.fetchNextPage()}>加载更多</button>
          </div>
        )}
      </section>

      {admin && current && (
        <div className="dc-actions">
          <button className="dc-btn dc-btn-primary" type="button" onClick={() => start(current)}>登记行情</button>
        </div>
      )}
      {entering && (
        <EnterSheets start={entering} products={products} now={now} onClose={() => setEntering(null)} onDone={done} />
      )}
      {correcting && (
        <CorrectSheets {...correcting} onClose={() => setCorrecting(null)} onDone={() => {
          queryClient.invalidateQueries({ queryKey: ['wealth-overview'] });
          queryClient.invalidateQueries({ queryKey: ['wealth-open'] });
        }} />
      )}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </Desk>
  );
}

// One calendar day of a product: its close and change, the day's rate (in bold where ±cap cut it) and net value, and where
// the close came from. The bank admin has one more column: 登记 on a day still waiting, 更正 on a day with its close or
// change (entered by hand too) and on a weekday taken as closed for want of a close (`inferred`, which says so).
function DayRow({ d, cap, inferred, admin, onEnter, onCorrect }: {
  d: OverviewDay; cap: number; inferred: boolean; admin: boolean; onEnter: () => void; onCorrect: () => void;
}) {
  const source = d.status === 'open' ? (d.source === 'manual' && d.created_by_name ? `${d.source_name} · ${d.created_by_name}` : d.source_name)
    : d.status === 'closed' ? <span className="dc-tag">{inferred ? '按休市计入' : '休市'}</span>
    : d.status === 'pending' ? <span className="dc-tag dc-tag-pending">待登记</span> : '—';
  return (
    <tr>
      <td>{monthDay(d.day)}</td>
      <td className="n">{d.close == null ? '—' : closeText(d.close)}</td>
      <td className="n">{pl(d.change)}</td>
      <td className="n">{pl(d.rate, d.rate != null && Math.abs(d.rate) >= cap)}</td>
      <td className="n">{d.nav == null ? '—' : d.nav.toFixed(6)}</td>
      <td>{source}</td>
      {admin && (
        <td>
          {d.status === 'pending' ? <button className="dc-btn dc-btn-ghost dc-btn-sm" type="button" aria-label={`登记${monthDay(d.day)}的行情`} onClick={onEnter}>登记</button>
            : d.status === 'open' || inferred ? <button className="dc-btn dc-btn-ghost dc-btn-sm" type="button" aria-label={`更正${monthDay(d.day)}的行情`} onClick={onCorrect}>更正</button>
            : null}
        </td>
      )}
    </tr>
  );
}

// 登记行情: the product, the day, its change and where it came from, then a second look; what the server refuses is said
// in the sheet.
function EnterSheets({ start, products, now, onClose, onDone }: {
  start: { product: string; day: string }; products: OverviewProduct[]; now: string; onClose: () => void; onDone: (product: string, day: string) => void;
}) {
  const [key, setKey] = useState(start.product);
  const [day, setDay] = useState(start.day);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<{ title: string; text: string } | null>(null);
  // The product picked may leave the list while the sheet is open: the sheet closes then.
  const product = products.find((p) => p.key === key);
  const change = parseChange(text);
  const wrong = !!text && change === null;
  const gone = !product;
  useEffect(() => { if (gone) onClose(); }, [gone, onClose]);

  function pick(k: string) {
    setKey(k);
    setDay(products.find((p) => p.key === k)?.missing[0] ?? lastWeekday(now));
  }

  async function record() {
    setBusy(true);
    setRefusal(null);
    try {
      await call('record_wealth_day', { p_product: key, p_day: day, p_change: change, p_note: note.trim() });
      onDone(key, day);
    } catch (e) {
      const err = e instanceof AppError ? e : new AppError('');
      setRefusal(explain(err.code, { ...err.detail, wealth: 'record', name: products.find((p) => p.key === err.detail.product)?.name ?? product?.name }));
      setBusy(false);
    }
  }

  if (!product) return null;
  if (confirming && change !== null) {
    return (
      <ConfirmSheet title={`按涨跌 ${entered(change)} 登记${product.name} ${monthDay(day)}？`} confirm="确认登记" busy={busy} onConfirm={record}
        text={`${product.name}的净值从这一天起按顺序补上，持有它的理财随之变动。登记后不能修改。`}
        onClose={() => { setConfirming(false); setRefusal(null); }}>
        {refusal && <Notice tone="danger" title={refusal.title}>{refusal.text}</Notice>}
      </ConfirmSheet>
    );
  }
  return (
    <ConfirmSheet title={`登记${product.name} ${monthDay(day)} 的行情`} confirm="下一步" ready={change !== null && !!note.trim()}
      onConfirm={() => setConfirming(true)} onClose={onClose}>
      <div className="dc-stack">
        <label className="dc-field">
          <span className="dc-field-label"><Icon name="invest" />品种</span>
          <span className="dc-select">
            <select aria-label="品种" value={key} onChange={(e) => pick(e.target.value)}>
              {products.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
            </select>
          </span>
        </label>
        <DatePicker label="日期" value={day} max={shiftDay(now, -1)} rule="只能登记已经过去的工作日" onChange={setDay} />
        <label className={`dc-field ${wrong ? 'is-error' : ''}`}>
          <span className="dc-field-label"><Icon name="invest" />行情涨跌</span>
          <span className="dc-input-wrap">
            <input autoComplete="off" className="dc-input" inputMode="decimal" aria-label="行情涨跌" value={text} placeholder="例如 −0.80"
              onChange={(e) => setText(e.target.value.replace(/[^\d.\-−]/g, '').slice(0, 9))} />
            <span className="dc-input-unit">%</span>
          </span>
          {wrong && <span className="dc-field-hint"><Icon name="warning" />行情涨跌要在 −50% 到 50% 之间，最多 4 位小数。</span>}
        </label>
        <label className="dc-field">
          <span className="dc-field-label"><Icon name="passbook" />说明</span>
          <span className="dc-input-wrap dc-input-area">
            <textarea autoComplete="off" className="dc-input" rows={2} maxLength={200} value={note} placeholder="写明数据从哪里来" onChange={(e) => setNote(e.target.value)} />
          </span>
          <span className="dc-field-hint">必填，最多 200 字</span>
        </label>
        <p className="dc-caption">这一天休市的不用登记。请从最早的一天起按顺序登记：登记了后面的日子，前面没有行情的工作日会按休市算。</p>
      </div>
    </ConfirmSheet>
  );
}

// 更正 (§10.10): one sheet in three steps. 填写: the day as it stands, by its close or by its change (by the change alone
// when no close before it is known), and where the right one came from; 确认: before and after; 结果: each net value
// worked out again. INVALID_INPUT on a field is said under it (back on 填写); anything else stays on its step in a
// notice, and WEALTH_DAY_USED leaves only 关闭. The page reads again as soon as the server has corrected the day.
function CorrectSheets({ product, d, inferred, prev, onClose, onDone }: Correcting & { onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState<'fill' | 'confirm' | 'done'>('fill');
  const [by, setBy] = useState<'close' | 'change'>(prev == null ? 'change' : 'close');
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<{ field: 'value' | 'note'; text: string } | null>(null);
  const [refusal, setRefusal] = useState<{ title: string; text: string; used: boolean } | null>(null);
  const [result, setResult] = useState<Correction | null>(null);
  const value = by === 'close' ? parseClose(text) : parseChange(text);
  const after = value == null ? null : corrected(prev, by, value);
  const ok = after != null && (by === 'change' || after.change != null);
  const say = (field: string) => explain('INVALID_INPUT', { wealth: 'correct', field }).text;
  const valueWrong = wrong?.field === 'value' ? wrong.text : text && !ok ? say(by) : null;
  const day = `${product.name} ${monthDay(d.day)}`;
  const now = inferred ? '按休市计入' : d.change == null ? '—' : signedPct(d.change);
  const closeOf = (n: number | null) => (n == null ? '—' : closeText(n));

  function switchBy(next: 'close' | 'change') {
    setBy(next);
    setText('');
    setWrong(null);
  }

  async function correct() {
    setBusy(true);
    setRefusal(null);
    try {
      setResult(await call<Correction>('correct_wealth_day', {
        p_product: product.key, p_day: d.day, p_close: by === 'close' ? value : null, p_change: by === 'change' ? value : null, p_note: note.trim(),
      }));
      setStep('done');
      onDone();
    } catch (e) {
      const err = e instanceof AppError ? e : new AppError('');
      const field = String(err.detail.field);
      const said = explain(err.code, { ...err.detail, wealth: 'correct', name: product.name });
      if (err.code === 'INVALID_INPUT' && ['close', 'change', 'note'].includes(field)) {
        setWrong({ field: field === 'note' ? 'note' : 'value', text: said.text });
        setStep('fill');
      } else {
        setRefusal({ ...said, used: err.code === 'WEALTH_DAY_USED' });
        if (err.code === 'INVALID_INPUT') setStep('fill');
      }
    }
    setBusy(false);
  }

  const notice = refusal && <Notice tone="danger" title={refusal.title}>{refusal.text}</Notice>;
  if (step === 'done' && result) {
    return (
      <ConfirmSheet title={`已更正${day} 的行情`} confirm="完成" cancel={null} onConfirm={onClose} onClose={onClose}>
        <div className="dc-sheet-body dc-stack">
          {result.navs.length ? (
            <>
              <p className="dc-caption">净值从 {monthDay(result.nav_day ?? result.navs[0].day)} 起重算：</p>
              <div className="dc-table-scroll">
                <table className="dc-table" aria-label="重算的净值">
                  <thead><tr><th scope="col">日期</th><th scope="col" className="n">原净值</th><th scope="col" className="n">新净值</th></tr></thead>
                  <tbody>
                    {result.navs.map((n) => (
                      <tr key={n.day}><td>{monthDay(n.day)}</td><td className="n">{n.old_nav == null ? '—' : n.old_nav.toFixed(6)}</td><td className="n">{n.nav.toFixed(6)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : <p className="dc-sheet-text">净值没有变化。</p>}
          {result.next?.change != null && (
            <p className="dc-caption">下一个交易日 {monthDay(result.next.day)} 的涨跌随之改为 {signedPct(result.next.change)}。</p>
          )}
        </div>
      </ConfirmSheet>
    );
  }
  if (step === 'confirm' && after) {
    return (
      <ConfirmSheet title={`更正${day} 的行情？`} busy={busy} onClose={onClose} cancel={null}
        {...refusal?.used ? { confirm: '关闭', onConfirm: onClose }
          : { confirm: '确认更正', onConfirm: correct, alt: { label: '返回', onClick: () => { setRefusal(null); setStep('fill'); } } }}>
        <div className="dc-sheet-body dc-stack">
          <dl className="dc-kv">
            <div><dt>收盘价</dt><dd>{closeOf(d.close)} → {closeOf(after.close)}</dd></div>
            <div><dt>涨跌</dt><dd>{now} → {after.change == null ? '—' : by === 'change' ? entered(after.change) : signedPct(after.change)}</dd></div>
            <div><dt>说明</dt><dd>{note.trim()}</dd></div>
          </dl>
          <p className="dc-sheet-text">更正记入操作日志，不能撤回；再错了可以再更正。</p>
          {notice}
        </div>
      </ConfirmSheet>
    );
  }
  return (
    <ConfirmSheet title={`更正${day} 的行情`} confirm="下一步" ready={ok && !!note.trim() && !wrong}
      onConfirm={() => { setRefusal(null); setStep('confirm'); }} onClose={onClose}>
      <div className="dc-sheet-body dc-stack">
        <dl className="dc-kv">
          <div><dt>现在的收盘价</dt><dd>{closeOf(d.close)}</dd></div>
          <div><dt>现在的涨跌</dt><dd>{now}</dd></div>
          <div><dt>前一收盘价</dt><dd>{closeOf(prev)}</dd></div>
        </dl>
        {prev == null ? <p className="dc-caption">这一天之前没有收盘价，只能填涨跌。</p> : (
          <fieldset className="dc-seg" aria-label="更正方式">
            {(['close', 'change'] as const).map((k) => (
              <label key={k}>
                <input type="radio" name="wealth-correct-by" checked={by === k} onChange={() => switchBy(k)} />
                <span>{k === 'close' ? '按收盘价' : '按涨跌'}</span>
              </label>
            ))}
          </fieldset>
        )}
        <label className={`dc-field ${valueWrong ? 'is-error' : ''}`}>
          <span className="dc-field-label">{by === 'close' ? '收盘价' : '行情涨跌'}</span>
          <span className="dc-input-wrap">
            <input autoComplete="off" className="dc-input" inputMode="decimal" aria-label={by === 'close' ? '收盘价' : '行情涨跌'} value={text}
              placeholder={by === 'close' ? undefined : '例如 −0.80'}
              onChange={(e) => { setWrong(null); setText(by === 'close' ? e.target.value.replace(/[^\d.,]/g, '').slice(0, 16) : e.target.value.replace(/[^\d.\-−]/g, '').slice(0, 9)); }} />
            {by === 'change' && <span className="dc-input-unit">%</span>}
          </span>
          {valueWrong ? <span className="dc-field-hint"><Icon name="warning" />{valueWrong}</span>
            : by === 'close' && <span className="dc-field-hint">涨跌按前一收盘价算出{ok && after.change != null ? `：${signedPct(after.change)}` : ''}</span>}
        </label>
        <label className={`dc-field ${wrong?.field === 'note' ? 'is-error' : ''}`}>
          <span className="dc-field-label">说明</span>
          <span className="dc-input-wrap dc-input-area">
            <textarea autoComplete="off" className="dc-input" rows={2} maxLength={200} aria-label="说明" value={note}
              onChange={(e) => { setWrong(null); setNote(e.target.value); }} />
          </span>
          {wrong?.field === 'note' ? <span className="dc-field-hint"><Icon name="warning" />{wrong.text}</span>
            : <span className="dc-field-hint">必填，写数据从哪里来，最多 200 字</span>}
        </label>
        <p className="dc-caption">{product.name}从这一天起的净值会按顺序重算，持有它的理财随之变动。已经有理财按这些净值买入、卖出或平仓的，不能更正。</p>
        {notice}
      </div>
    </ConfirmSheet>
  );
}
