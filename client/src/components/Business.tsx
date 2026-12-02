import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { addCash, cashTotal, describeCash, nonEmpty, planPayout, type Counts } from '@/lib/cash';
import {
  buyWealth, classOf, deposit, loanPreview, loanQuote, newId, openLoan, openTermDeposit, purchase, repayLoan, sellWealth, termQuote, useSettings, wealthQuote,
  withdraw, withdrawTermEarly,
  type Student, type TxnResult,
} from '@/lib/counter';
import { AppError, explain } from '@/lib/errors';
import { formatAmount, formatCenti, formatRate, formatSigned, signClass } from '@/lib/format';
import { call } from '@/lib/rpc';
import { offlineQueue } from '@/lib/offline-queue';
import { useOnline } from '@/lib/online';
import { useBump, useNewRows } from '@/lib/motion';
import { dutyCash, useStaleRefusal } from '@/lib/duty';
import {
  about, amountHint as loanAmountHint, interestText, lastDue, overdueText, planText, rateText, repayProblem, repaySplit,
  type LoanDetail, type LoanPlan, type LoanQuote,
} from '@/lib/loans';
import { useMe } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { monthDay } from '@/lib/term';
import { amountHint, backCenti, type TermDeposit } from '@/lib/term-deposits';
import { toTxn, type TxnRow } from '@/lib/txns';
import {
  amountHint as wealthHint, buyText, dayName, fullRate, gain, holdingName, leverageBlocked, leveragePreview, leverageText, leveredBuyText, nav4,
  productDay, type Holding,
} from '@/lib/wealth';
import { CashCounter, QtySum, Summary } from './Counter';
import { FilterBar, filtered, NO_FILTER, wrongTimes, type Filter } from './Filter';
import { Stats } from './Report';
import { CreditGauge, useGaugeCurve } from './Credit';
import { LOAN_TAGS, PeriodList, PlanTable, useLoanSettings } from './Loan';
import { Slider } from './Slider';
import { ConfirmSheet } from './Sheet';
import { TxnListLoading } from './Account';
import { today } from './DatePicker';
import { TermList } from './TermDeposit';
import { WealthList } from './Invest';
import { Toast } from './Toast';
import { FloatAddSheet } from './Duty';
import { ChoicesLoading, DenomsLoading, KvLoading, TilesLoading } from './Skeleton';
import { Icon, Notice } from './ui';

// The counter's businesses for one student (PHASE-1.md §7.5, design system CounterServicePage). Each panel is the
// entry on the left and the 办理单 on the right: the businesses already done in this visit, the one being entered,
// and the balance after it. A deposit is done at once with the main button; a withdrawal or an exchange is checked
// once more in a sheet first, since its notes or goods leave the counter. A mistake is put right with 冲正 on its
// line in the 办理单. A finished business goes to onDone and the panel starts again empty;
// onEnd ends the visit. `amount` is the change to the account (null when it is untouched: a cash exchange, an
// offline deposit's balance); `txnId` is null when the line has no 冲正 here: an offline deposit until it is uploaded,
// a 提前支取 or a 理财转回. `termId` ties a 开定期 to its 提前支取 in the same visit, after which the 开定期 has no 冲正 either, and
// `wealthId` a 买理财 to its 卖出 the same way; `loanId`
// ties a 贷款 to its 还款, and only the latest of them has 冲正. `type` is the transaction's, for the reason a 冲正 is refused.
export type Served = {
  label: string; detail: string; amount: number | null; txnNo: string | null; txnId: string | null; reversed?: boolean; termId?: string;
  loanId?: string; wealthId?: string; type?: string;
};
type Props = { student: Student; served: Served[]; onDone: (s: Served) => void; onEnd: () => void; onReverse: (s: Served) => void };
type Problem = { title: string; text: string } | null;
type Current = { label: string; detail: string; amount: string } | null;

// `payout` says what cash the business pays out (cash: 取款 or a loan paid in cash; change: 兑换找零), for the limit on it.
const failure = (e: unknown, payout?: 'cash' | 'change') => {
  const err = e instanceof AppError ? e : new AppError('');
  return { err, problem: explain(err.code, payout ? { ...err.detail, payout } : err.detail) };
};

export const servedAmount = (s: Served) => (s.amount === null ? '现金' : formatSigned(s.amount));

// What is being entered and not yet done, for 结束办理's confirmation: "取款 15 HTB" (the counter provides it).
export const Draft = createContext<(what: string | null) => void>(() => {});
const draftOf = (c: Current) => {
  if (!c) return null;
  const amount = c.amount.replace(/^[+−]|^现金 /, '');
  return amount === '现金' ? c.label : `${c.label} ${amount} HTB`;
};

// 办理单: what this visit has done (newest last, popping in, each with its 冲正), the business being entered, the
// balance after it, and the one way to end the visit.
function Receipt({ served, current, after, onEnd, onReverse }: {
  served: Served[]; current: Current; after: number | string | null; onEnd: () => void; onReverse: (s: Served) => void;
}) {
  const setDraft = useContext(Draft);
  const draft = draftOf(current);
  useEffect(() => {
    setDraft(draft);
    return () => setDraft(null);
  }, [setDraft, draft]);
  return (
    <aside className="dc-card is-sticky" aria-label="办理单">
      <h2 className="heading has-gap">办理单</h2>
      <dl className="dc-kv" aria-live="polite">
        {served.map((s, i) => (
          <div key={i} className="dc-pop" style={s.reversed ? { opacity: 0.6 } : undefined}>
            <dt>
              {s.label}{s.reversed && '（已冲正）'}
              <small className="dc-top-sub">{[s.detail, s.txnNo ?? '联网后入账'].filter(Boolean).join(' · ')}</small>
              {s.txnId && !s.reversed && !served.some((x) => x !== s && ((s.termId && x.termId === s.termId) || (s.wealthId && x.wealthId === s.wealthId)))
                && !served.slice(i + 1).some((x) => s.loanId && x.loanId === s.loanId && x.type === 'repay' && !x.reversed) && (
                <button className="dc-btn dc-btn-ghost dc-btn-sm dc-btn-inline" type="button" style={{ marginTop: 'var(--space-1)' }}
                  aria-label={`冲正${s.label}`} onClick={() => onReverse(s)}><Icon name="transfer" />冲正</button>
              )}
            </dt>
            <dd>{servedAmount(s)}</dd>
          </div>
        ))}
        {current && <div><dt>{current.label}（正在办理）<small className="dc-top-sub">{current.detail}</small></dt><dd>{current.amount}</dd></div>}
        {current && after !== null && <div><dt>办理后余额</dt><dd>{typeof after === 'number' ? `${formatAmount(after)} HTB` : after}</dd></div>}
        {!served.length && !current && <div><dt>还没有办理业务</dt><dd /></div>}
      </dl>
      {served.length > 0 && (
        <button className="dc-btn dc-btn-secondary dc-btn-block" type="button" style={{ marginTop: 'var(--space-4)' }} onClick={onEnd}>
          结束办理 {served.filter((s) => !s.reversed).length} 笔
        </button>
      )}
    </aside>
  );
}

// The bar under every panel: the business's main button and its total.
function Bar({ busy, ready, label, onClick, totalLabel, total, note }: {
  busy: boolean; ready: boolean; label: string; onClick: () => void; totalLabel: string; total: number; note?: ReactNode;
}) {
  const totalRef = useBump<HTMLElement>(total);
  return (
    <div className="dc-actions">
      <button className={`dc-btn dc-btn-primary ${busy ? 'is-loading' : ''}`} type="button" disabled={busy || !ready} onClick={onClick}>
        {label}
      </button>
      <div className="dc-actions-total">
        <span>{totalLabel}{note && <small>{note}</small>}</span>
        <b ref={totalRef}>{formatAmount(total)}<small>HTB</small></b>
      </div>
    </div>
  );
}

// The notes in the cash box (配钞): what this duty's box should hold (duty_cash expected), read again after each
// business (its key is under ['duty'], and the visit invalidates it).
function useBox() {
  return useQuery({ queryKey: ['duty', 'box'], queryFn: () => dutyCash(), staleTime: 0 });
}

// 配钞 (design system CounterServicePage「配钞」): the notes to pay `amount` with out of the box, worked out as the server
// does; null while the box is read or when it cannot be (the main button waits). `extra` are notes taken in first (a
// cash purchase's). A business the server refused as CHANGE_UNAVAILABLE (`refuse`, true when it was that) reads the box
// again, and the server's numbers stand in the notice until the box is read.
function usePayout(amount: number, extra?: Counts) {
  const box = useBox();
  const faces = box.data?.denominations;
  const expected = box.data?.expected.counts;
  const extraKey = JSON.stringify(extra ?? {});
  const inBox = useMemo(() => (expected ? addCash(expected, JSON.parse(extraKey) as Counts) : null), [expected, extraKey]);
  const plan = useMemo(() => (faces && inBox ? planPayout(amount, inBox, faces) : null), [amount, faces, inBox]);
  const [refused, setRefused] = useState<{ detail: Record<string, unknown>; at: number } | null>(null);
  const server = refused && refused.detail.amount === amount && box.dataUpdatedAt <= refused.at ? refused.detail : null;
  const short = server ?? (plan && plan.short > 0 ? plan : null);
  const refuse = (e: unknown) => {
    if (!(e instanceof AppError && e.code === 'CHANGE_UNAVAILABLE')) return false;
    setRefused({ detail: e.detail, at: box.dataUpdatedAt });
    box.refetch();
    return true;
  };
  return { box, plan, short, refuse, inBox: inBox ?? {}, faces: faces ?? [], ready: !!plan && !short };
}

function PayoutNotes({ face, n, inBox }: { face: number; n: number; inBox: number }) {
  const ref = useBump<HTMLOutputElement>(n);
  return (
    <div className={`dc-qty ${n ? 'is-filled' : ''}`}>
      <div className="dc-qty-head">
        <span className="dc-qty-face">{face}<small>元</small></span>
        <span className="dc-qty-sum">盒里<b>{inBox}</b></span>
      </div>
      <div className="dc-qty-ctrl is-readonly">
        <output ref={ref} className="dc-qty-value" aria-label={`${face} 元 ${n} 张`}>{n}<small>张</small></output>
      </div>
    </div>
  );
}

// The 配钞 under the amount: read-only QtySteppers with the notes in the box; above them, when the box cannot make
// the amount, what is short, the notes to fetch and 补拿备用金 with those notes filled in. Skeleton while the box is
// read; a failure with 重试.
function PayoutPreview({ payout, kind }: { payout: ReturnType<typeof usePayout>; kind: string }) {
  const { box, plan, short, inBox, faces } = payout;
  const [fetching, setFetching] = useState<Counts | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  if (box.isError) {
    return (
      <Notice tone="danger" title="暂时无法读取储蓄盒的零钱"
        actions={<button className="dc-btn dc-btn-secondary dc-btn-sm" type="button" onClick={() => box.refetch()}>重试</button>}>
        请检查网络后重试。
      </Notice>
    );
  }
  const notice = short && explain('CHANGE_UNAVAILABLE', short);
  return (
    <>
      {notice && (
        <Notice icon="warning" title={notice.title} actions={
          <button className="dc-btn dc-btn-secondary dc-btn-sm" type="button" onClick={() => setFetching((short.fetch ?? {}) as Counts)}>补拿备用金</button>
        }>{notice.text}</Notice>
      )}
      <p className="dc-list-title">配钞</p>
      {!plan ? <DenomsLoading count={4} label="正在读取储蓄盒的零钱" /> : (
        <div className={`dc-denoms ${kind}`} role="group" aria-label="配钞">
          {[...faces].sort((a, b) => a - b).map((f) => <PayoutNotes key={f} face={f} n={plan.counts[f] ?? 0} inBox={Math.max(0, inBox[f] ?? 0)} />)}
        </div>
      )}
      {fetching && <FloatAddSheet initial={fetching} onClose={() => setFetching(null)}
        onDone={(total) => { setFetching(null); setToast(`已补拿备用金 ${formatAmount(total)} HTB`); }} />}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </>
  );
}

// 存款: count the notes by face value. Offline, or when the call gets no answer, the deposit is registered on this
// device and uploaded later under the same id (§7.7).
export function DepositPanel({ student, served, onDone, onEnd, onReverse }: Props) {
  const me = useMe().data!;
  const online = useOnline();
  const { denominations } = useSettings();
  const queryClient = useQueryClient();
  const stale = useStaleRefusal();
  const [counts, setCounts] = useState<Counts>({});
  const [id, setId] = useState(newId);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<Problem>(null);
  // Neither the server nor this device took the deposit (the call timed out and the offline queue could not store it):
  // the sheet stays open with the counts, says so, and its button tries again. No receipt.
  const [unrecorded, setUnrecorded] = useState(false);
  const amount = cashTotal(counts);
  // Offline the deposit is only registered, so there is no balance after it to show yet.
  const after = !online || student.balance === null ? null : student.balance + amount;

  function finish(result: TxnResult | null) {
    onDone(result
      ? { label: '存款', detail: describeCash(counts), amount, txnNo: result.txn_no, txnId: result.id }
      : { label: '存款（离线登记）', detail: describeCash(counts), amount, txnNo: null, txnId: null });
    setCounts({});
    setId(newId());
  }

  async function submit() {
    if (busy) return; // the same id is idempotent on the server too
    setBusy(true);
    setError(null);
    let keepOpen = false;
    // Registered on this device; false when it could not be stored (storage full or blocked).
    const queue = async () => {
      try {
        await offlineQueue.add({
          id, student_no: student.student_no, name: student.name, class: classOf(student), cash: nonEmpty(counts), amount,
          operator_id: me.profile.id, operator_name: me.profile.display_name, created_at: new Date().toISOString(),
        });
      } catch {
        return false;
      }
      queryClient.invalidateQueries({ queryKey: ['offline-deposits'] });
      return true;
    };
    const queued = async () => {
      if (await queue()) {
        setUnrecorded(false);
        finish(null);
      } else {
        setUnrecorded(true);
        keepOpen = true;
      }
    };
    try {
      if (!online) {
        await queued();
      } else {
        finish(await deposit(id, student.student_no, nonEmpty(counts)));
        setUnrecorded(false);
      }
    } catch (e) {
      stale(e);
      const { err, problem } = failure(e);
      if (err.code === 'NETWORK') {
        await queued();
      } else {
        setUnrecorded(false);
        setError(problem);
      }
    } finally {
      setBusy(false);
      if (!keepOpen) setConfirming(false);
    }
  }

  return (
    <>
      <div className="dc-split">
        <section className="dc-stack">
          <h2 className="heading">按面额录入张数</h2>
          <CashCounter faces={denominations} counts={counts} onChange={setCounts} kind="dc-kind-save" />
        </section>
        <Receipt served={served} onEnd={onEnd} onReverse={onReverse} after={online ? after : '待上传'}
          current={amount > 0 ? { label: '存款', detail: describeCash(counts), amount: formatSigned(amount) } : null} />
      </div>
      {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
      <Bar busy={busy} ready={amount > 0} onClick={() => setConfirming(true)}
        label={busy ? '正在存款' : amount > 0 ? `确认存款 ${formatAmount(amount)} HTB` : '请录入张数'}
        totalLabel="合计存入" total={amount} note={after !== null && `存入后余额 ${formatAmount(after)} HTB`} />
      {confirming && (
        <ConfirmSheet title={`为${student.name}存款 ${formatAmount(amount)} HTB？`} confirm={unrecorded ? '重试' : online ? '确认存款' : '登记存款'} busy={busy}
          text={online ? '请核对面额，确认后存入活期。' : '现在连不上网络，这笔先登记在这台设备上，联网后上传入账。'}
          onConfirm={submit} onClose={() => { setConfirming(false); setUnrecorded(false); }}>
          {unrecorded && (
            <Notice tone="danger" title="这笔存款没有登记">网络超时，这台设备也存不下离线存款。现金先不要放进储蓄盒，请检查网络后重试。</Notice>
          )}
          <Summary rows={[
            ['学生', `${student.name} · 学号 ${student.student_no}`], ['面额', describeCash(counts)], ['存款金额', `${formatAmount(amount)} HTB`],
          ]} total={after !== null ? ['存后余额', after] : undefined} />
        </ConfirmSheet>
      )}
    </>
  );
}

// 取款: the amount, the notes to pay out, and what is still allowed today.
export function WithdrawPanel({ student, served, onDone, onEnd, onReverse }: Props) {
  const settings = useSettings();
  const stale = useStaleRefusal();
  const [text, setText] = useState('');
  const [id, setId] = useState(newId);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<Problem>(null);
  const amount = Number(text) || 0;

  const balance = student.balance ?? 0;
  const single = settings.single[student.division];
  const daily = settings.daily[student.division];
  const todayLeft = daily === undefined ? undefined : Math.max(daily - (student.withdrawn_today ?? 0), 0);
  // Checked again by withdraw(); shown here so the teller sees the reason before confirming.
  const problem =
    !amount ? null
    : amount > balance ? `余额不足：可用余额 ${formatAmount(balance)} HTB，还差 ${formatAmount(amount - balance)} HTB`
    : single !== undefined && amount > single ? `超过单笔取款限额 ${formatAmount(single)} HTB`
    : todayLeft !== undefined && amount > todayLeft ? `超过今日取款限额：今日还可取款 ${formatAmount(todayLeft)} HTB`
    : null;
  const preview = usePayout(problem ? 0 : amount);
  const plan = preview.plan;
  const payout = plan ? describeCash(plan.counts) : '';
  const short = !!preview.short;

  async function submit() {
    if (busy) return; // the same id is idempotent on the server too
    setBusy(true);
    setError(null);
    try {
      const result = await withdraw(id, student.student_no, amount);
      onDone({ label: '取款', detail: `配钞 ${describeCash(result.denominations ?? {})}`, amount: -amount, txnNo: result.txn_no, txnId: result.id });
      setText('');
      setId(newId());
    } catch (e) {
      stale(e);
      if (!preview.refuse(e)) setError(failure(e, 'cash').problem);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <>
      <div className="dc-split">
        <section className="dc-stack">
          <label className={`dc-field ${problem ? 'is-error' : ''}`}>
            <span className="dc-field-label"><Icon name="withdraw" />取款金额</span>
            <span className="dc-input-wrap">
              <input autoComplete="off" className="dc-input" inputMode="numeric" autoFocus value={text} placeholder="请输入金额"
                onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              <span className="dc-input-unit">HTB</span>
            </span>
            <span className="dc-field-hint">
              {problem ? <><Icon name="warning" />{problem}</> : `单笔最多 ${single ?? '—'} HTB`}
            </span>
          </label>
          {!!amount && !problem && <PayoutPreview payout={preview} kind="dc-kind-withdraw" />}
        </section>
        <Receipt served={served} onEnd={onEnd} onReverse={onReverse} after={Math.max(balance - amount, 0)}
          current={amount ? { label: '取款', detail: payout && !short ? `配钞 ${payout}` : '', amount: formatSigned(-amount) } : null} />
      </div>
      {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
      <Bar busy={busy} ready={!!amount && !problem && preview.ready} onClick={() => setConfirming(true)}
        label={busy ? '正在取款' : !amount ? '请输入金额' : problem ? '金额超出可取范围' : short ? '零钱不够' : `确认取款 ${formatAmount(amount)} HTB`}
        totalLabel="合计取款" total={amount} note={`取款后余额 ${formatAmount(Math.max(balance - amount, 0))} HTB`} />
      {confirming && (
        <ConfirmSheet title={`为${student.name}取款 ${formatAmount(amount)} HTB？`} text="请核对金额，确认后按下面的配钞付给学生。"
          confirm="确认取款" busy={busy} onConfirm={submit} onClose={() => setConfirming(false)}>
          <Summary rows={[
            ['学生', `${student.name} · 学号 ${student.student_no}`], ['取款金额', `${formatAmount(amount)} HTB`], ['配钞', payout],
            ['取款后余额', `${formatAmount(Math.max(balance - amount, 0))} HTB`],
          ]} />
        </ConfirmSheet>
      )}
    </>
  );
}

const INACTIVE: Record<string, string> = { frozen: '账户已冻结', graduated: '账户已毕业' };

// 定期 (PHASE-2.md §10.2, design system TermDeposit): from term_quote, the five lengths with their fixed rates (in term
// and in the holidays alike), the amount out of 活期 with what comes back at maturity, and the student's 定期 with
// 提前支取. 开定期 is checked once more in a sheet; a refusal stays in the sheet. A frozen or graduated account only lists
// its 定期.
export function TermPanel({ student, served, onDone, onEnd, onReverse }: Props) {
  const stale = useStaleRefusal();
  const done = served.length + served.filter((s) => s.reversed).length;
  const quote = useQuery({ queryKey: ['term-quote', student.student_no, done], queryFn: () => termQuote(student.student_no) });
  const [weeks, setWeeks] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [id, setId] = useState(newId);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [early, setEarly] = useState<TermDeposit | null>(null);
  const [error, setError] = useState<Problem>(null);
  const [toast, setToast] = useState<string | null>(null);
  const q = quote.data;
  const now = today();
  const inactive = INACTIVE[student.status];
  const amount = Number(text) || 0;
  const balance = q?.balance ?? student.balance ?? 0;
  const option = q?.options.find((o) => o.weeks === weeks);
  const hint = amountHint(amount, balance, option);
  const open = !!q && !inactive;
  const ready = !!option && !!amount && !hint.error;
  const what = option ? `${option.weeks} 周，${monthDay(option.matures_on)} 到期` : '';

  async function submit() {
    if (busy || !option) return; // the same id is idempotent on the server too
    setBusy(true);
    setError(null);
    try {
      const result = await openTermDeposit(id, student.student_no, amount, option.weeks);
      onDone({ label: '开定期', detail: what, amount: -amount, txnNo: result.txn_no, txnId: result.id, termId: result.term.id });
      setConfirming(false);
      setWeeks(null);
      setText('');
      setId(newId());
    } catch (e) {
      stale(e);
      setError(failure(e).problem);
      quote.refetch();
    } finally {
      setBusy(false);
    }
  }

  async function withdrawEarly() {
    if (busy || !early) return; // sent again, the server returns the same 提前支取
    setBusy(true);
    setError(null);
    try {
      const result = await withdrawTermEarly(early.id);
      const interest = formatCenti(result.term.interest_centi ?? 0);
      onDone({ label: '提前支取', detail: `${early.weeks} 周定期，利息 ${interest} HTB`, amount: result.amount, txnNo: result.txn_no, txnId: null, termId: early.id });
      setEarly(null);
      setToast(`已提前支取，利息 ${interest} HTB`);
    } catch (e) {
      stale(e);
      setError(failure(e).problem);
      quote.refetch();
    } finally {
      setBusy(false);
    }
  }

  const list = q && (
    <>
      <p className="dc-list-title">定期</p>
      {q.deposits.some((d) => d.status !== 'reversed')
        ? <TermList deposits={q.deposits} today={now} onWithdraw={inactive ? undefined : (d) => { setError(null); setEarly(d); }} />
        : <section className="dc-card"><p className="dc-caption">还没有定期。</p></section>}
    </>
  );
  return (
    <>
      {inactive && <Notice title={`${inactive}，不能开定期或提前支取；定期照常到期转回活期。`} />}
      <div className="dc-split">
        <section className="dc-stack">
          {quote.error ? <Notice tone="danger" title="暂时无法读取定期">请检查网络后再试一次。</Notice>
            : !q ? <KvLoading rows={3} />
            : open && (
              <>
                <div className="dc-choices dc-kind-save" role="radiogroup" aria-label="存期">
                  {q.options.map((o) => (
                    <label key={o.weeks} className="dc-choice">
                      <input type="radio" name="weeks" checked={weeks === o.weeks} onChange={() => setWeeks(o.weeks)} />
                      <span><b>{o.weeks} 周</b><small>{monthDay(o.matures_on)} 到期</small><small>{formatRate(o.rate)}/周</small></span>
                    </label>
                  ))}
                </div>
                <label className={`dc-field ${hint.error ? 'is-error' : ''}`}>
                  <span className="dc-field-label"><Icon name="savings" />定期金额</span>
                  <span className="dc-input-wrap">
                    <input autoComplete="off" className="dc-input" inputMode="numeric" value={text} placeholder="请输入金额"
                      onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                    <span className="dc-input-unit">HTB</span>
                  </span>
                  <span className="dc-field-hint">{hint.error && <Icon name="warning" />}{hint.text}</span>
                </label>
              </>
            )}
          {list}
        </section>
        <Receipt served={served} onEnd={onEnd} onReverse={onReverse} after={Math.max(balance - amount, 0)}
          current={open && option && amount ? { label: '开定期', detail: what, amount: formatSigned(-amount) } : null} />
      </div>
      {error && !confirming && !early && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
      {open && (
        <Bar busy={busy} ready={ready} onClick={() => { setError(null); setConfirming(true); }}
          label={busy ? '正在开定期' : '开定期'} totalLabel="存入定期" total={amount}
          note={`办理后余额 ${formatAmount(Math.max(balance - amount, 0))} HTB`} />
      )}
      {confirming && option && (
        <ConfirmSheet title={`给${student.name}开定期 ${formatAmount(amount)} HTB？`} confirm="确认开定期" busy={busy}
          onConfirm={submit} onClose={() => { setConfirming(false); setError(null); }}>
          <Summary rows={[
            ['存期', `${option.weeks} 周`], ['到期日', monthDay(option.matures_on)], ['周利率', `${formatRate(option.rate)}/周（到期前不变）`],
            ['到期拿回', `${backCenti(amount, option)} HTB`], ['活期余额', `${formatAmount(balance)} → ${formatAmount(balance - amount)} HTB`],
          ]} />
          <p className="dc-caption">到期当天结束时自动转回活期。提前支取只按活期算利息。</p>
          {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
        </ConfirmSheet>
      )}
      {early && (
        <ConfirmSheet title={`提前支取这笔定期 ${formatAmount(early.principal)} HTB？`} confirm="提前支取" busy={busy}
          text="不付定期利息，只按活期利率算存入这些天的利息，当天支取没有利息。本金和利息转回活期。"
          onConfirm={withdrawEarly} onClose={() => { setEarly(null); setError(null); }}>
          {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
        </ConfirmSheet>
      )}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </>
  );
}

// 理财 (PHASE-2.md §10.10, design system Invest 柜台「理财」面板): from wealth_quote, the risk, the six products with
// their net value and that day's rate, the amount out of 活期, and the student's 理财 with 卖出 from the day after it was
// bought. 买入 and 卖出 are checked once more in a sheet; a refusal stays in the sheet. A frozen or graduated account keeps
// its 理财 moving with the net values but buys and sells nothing.
export function WealthPanel({ student, served, onDone, onEnd, onReverse }: Props) {
  const stale = useStaleRefusal();
  const done = served.length + served.filter((s) => s.reversed).length;
  const quote = useQuery({ queryKey: ['wealth-quote', student.student_no, done], queryFn: () => wealthQuote(student.student_no) });
  const [key, setKey] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [picked, setLeverage] = useState(1);
  const [id, setId] = useState(newId);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [selling, setSelling] = useState<Holding | null>(null);
  const [error, setError] = useState<Problem>(null);
  const [toast, setToast] = useState<string | null>(null);
  const q = quote.data;
  const now = q?.today ?? today();
  const inactive = INACTIVE[student.status];
  const amount = Number(text) || 0;
  const balance = q?.balance ?? student.balance ?? 0;
  const product = q?.products.find((p) => p.key === key);
  const hint = wealthHint(amount, balance);
  const open = !inactive && !quote.error;
  const ready = !!q && !!product && !!amount && !hint.error;
  // 杠杆: 1 倍 while the student may not borrow (blocked) or the rate is not known.
  const lev = q?.leverage;
  const levBlocked = !lev || !!lev.blocked || lev.rate == null;
  const leverage = levBlocked ? 1 : Math.min(picked, lev.max);
  const preview = product && leverage > 1 ? leveragePreview(product, amount, leverage, lev!.rate) : null;
  const named = product ? `${product.name}${leverage > 1 ? ` ${leverage} 倍` : ''}` : '';
  const what = product ? `${named}，净值 ${nav4(product.nav ?? 1)}` : '';
  const refusal = (e: unknown, wealth: 'buy' | 'sell') => {
    const err = e instanceof AppError ? e : new AppError('');
    return explain(err.code, { ...err.detail, wealth, today: now });
  };

  async function submit() {
    if (busy || !product) return; // the same id is idempotent on the server too
    setBusy(true);
    setError(null);
    try {
      const result = await buyWealth(id, student.student_no, product.key, amount, leverage);
      const nav = nav4(result.holding.buy_nav ?? product.nav ?? 1);
      onDone({ label: '买理财', detail: `${named}，净值 ${nav}`, amount: -amount, txnNo: result.txn_no, txnId: result.id, wealthId: result.holding.id, type: 'wealth_buy' });
      setToast(`已买入${product.name} ${formatAmount(amount)} HTB，${leverage > 1 ? `${leverage} 倍，` : ''}净值 ${nav}`);
      setConfirming(false);
      setKey(null);
      setText('');
      setLeverage(1);
      setId(newId());
    } catch (e) {
      stale(e);
      setError(refusal(e, 'buy'));
      quote.refetch();
    } finally {
      setBusy(false);
    }
  }

  async function sell() {
    if (busy || !selling) return; // sent again, the server returns the same 卖出
    setBusy(true);
    setError(null);
    try {
      const result = await sellWealth(selling.id);
      const g = gain(result.holding.gain_centi);
      onDone({ label: '理财转回', detail: `${selling.name}，${g.text}`, amount: result.amount, txnNo: result.txn_no, txnId: null, wealthId: selling.id });
      setSelling(null);
      setToast(`已卖出，转回活期 ${formatAmount(result.amount)} HTB`);
    } catch (e) {
      stale(e);
      setError(refusal(e, 'sell'));
      quote.refetch();
    } finally {
      setBusy(false);
    }
  }

  const list = q && (
    <div>
      <p className="dc-list-title">理财</p>
      <div className="dc-stack">
        {inactive && (
          <p className="dc-caption">{student.status === 'graduated' ? '账户已毕业，理财照常涨跌，不能在柜台卖出。' : '账户已冻结，理财照常涨跌，解冻后才能卖出。'}</p>
        )}
        {q.holdings.length
          ? <WealthList holdings={q.holdings} today={now} blocked={inactive && (student.status === 'graduated' ? '已毕业' : '账户冻结')}
            onSell={(h) => { setError(null); setSelling(h); }} />
          : <section className="dc-card"><p className="dc-caption">还没有理财。</p></section>}
      </div>
    </div>
  );
  const sellNav = selling && selling.weeks == null && q?.products.find((p) => p.key === selling.product)?.nav;
  const sellGain = selling && gain(selling.gain_centi);
  return (
    <>
      {inactive && <Notice title={`${inactive}，不能买理财。`} />}
      <div className="dc-split">
        <section className="dc-stack">
          {open && (
            <Notice title="理财可能亏损" icon="warning">每个品种跟着一种行情每天涨跌，卖出时拿回的钱可能少于本金。买入第二天起可以卖出。加了杠杆的涨跌放大几倍，还要付利息，亏完会自动平仓。</Notice>
          )}
          {quote.error ? (
            <Notice tone="danger" title="暂时无法读取净值">
              请检查网络后重试。
              <button className="dc-btn dc-btn-secondary dc-btn-sm" type="button" onClick={() => quote.refetch()}>重试</button>
            </Notice>
          ) : !q ? (open && <ChoicesLoading label="正在加载品种" />) : open && (
            <>
              <div className="dc-choices is-products" role="radiogroup" aria-label="品种">
                {q.products.map((p) => {
                  const day = productDay(p, now);
                  return (
                    <label key={p.key} className="dc-choice">
                      <input type="radio" name="wealth-product" checked={key === p.key} onChange={() => setKey(p.key)} />
                      <span>
                        <b>{p.name}</b>
                        <small>净值 {nav4(p.nav ?? 1)}</small>
                        {day && <small><span className={`dc-pl ${day.cls}`}>{day.text}</span></small>}
                        {p.waiting && <small>行情待登记</small>}
                      </span>
                    </label>
                  );
                })}
              </div>
              <label className={`dc-field ${hint.error ? 'is-error' : ''}`}>
                <span className="dc-field-label"><Icon name="invest" />理财金额</span>
                <span className="dc-input-wrap">
                  <input autoComplete="off" className="dc-input" inputMode="numeric" value={text} placeholder="请输入金额"
                    onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 7))} />
                  <span className="dc-input-unit">HTB</span>
                </span>
                <span className="dc-field-hint">{hint.error && <Icon name="warning" />}{hint.text}</span>
              </label>
              {product && amount > 0 && !hint.error && (
                <p className="dc-caption">{leverage > 1 ? leveredBuyText(product, amount, leverage, lev!.rate!) : buyText(product, amount)}</p>
              )}
              <Slider label="倍数" min={1} max={lev?.max ?? 10} value={leverage} onChange={setLeverage} text={leverageText}
                disabled={levBlocked} hint={leverageBlocked(lev?.blocked ?? null)} />
            </>
          )}
          {list}
        </section>
        <Receipt served={served} onEnd={onEnd} onReverse={onReverse} after={Math.max(balance - amount, 0)}
          current={open && product && amount ? { label: '买理财', detail: what, amount: formatSigned(-amount) } : null} />
      </div>
      {error && !confirming && !selling && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
      {open && (
        <Bar busy={busy} ready={ready} onClick={() => { setError(null); setConfirming(true); }}
          label={busy ? '正在买入' : q && !product ? '先选品种' : '买入理财'} totalLabel="买入理财" total={amount}
          note={`办理后余额 ${formatAmount(Math.max(balance - amount, 0))} HTB`} />
      )}
      {confirming && product && (
        <ConfirmSheet title={`给${student.name}买${product.name} ${formatAmount(amount)} HTB？`} confirm="确认买入" busy={busy}
          onConfirm={submit} onClose={() => { setConfirming(false); setError(null); }}>
          <Summary rows={[
            ['品种', product.name],
            ...(preview ? [
              ['倍数', `${leverage} 倍`], ['借来的金额', `${formatAmount(preview.borrowed)} HTB（不进活期）`],
              ['周利率', `${fullRate(lev!.rate!)}（买入时锁定）`], ['每天利息', `${formatCenti(preview.daily)} HTB`],
              ['平仓净值', `${nav4(preview.liquidation ?? 0)}（约数，没算利息）`],
            ] as [string, string][] : []),
            ['买入净值', `${nav4(product.nav ?? 1)}（${dayName(product.nav_day ?? now, now)}）`], ['可以卖出', '明天起'],
            ['期限', '没有期限，卖出前一直随净值涨跌'], ['活期余额', `${formatAmount(balance)} → ${formatAmount(balance - amount)} HTB`],
          ]} />
          <p className="dc-caption is-danger"><Icon name="warning" />{leverage > 1
            ? `涨跌放大 ${leverage} 倍，还要付利息。亏完会自动平仓，最多亏光本金 ${formatAmount(amount)} HTB，不欠款。`
            : `理财可能亏损，卖出时拿回的钱可能少于 ${formatAmount(amount)} HTB，最多亏光本金。`}</p>
          <p className="dc-caption">按办理时的净值成交。</p>
          {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
        </ConfirmSheet>
      )}
      {selling && sellGain && (
        <ConfirmSheet title={`卖出这笔${holdingName(selling)}？`} confirm="卖出" busy={busy}
          text={`${sellNav ? `按当前净值 ${nav4(sellNav)}，` : ''}现值 ${formatCenti(selling.value_centi)} HTB${selling.leverage > 1 ? `（已扣利息 ${formatCenti(selling.interest_centi)} HTB）` : ' '}转回活期，${sellGain.text}。卖出后不再随净值涨跌。`}
          onConfirm={sell} onClose={() => { setSelling(null); setError(null); }}>
          {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
        </ConfirmSheet>
      )}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </>
  );
}

// 贷款 (PHASE-2.md §10.3–10.9, design system Loan): from loan_quote, the score with the limit, this week's rate and the
// term's end on top; under it a new loan, the open loan with its plan and 还款, or why there can be neither (`blocked`).
// 放款 and 还款 are checked once more in a sheet; a refusal stays in the sheet. What a payment pays (next.amount, payoff)
// is the server's; a 还款 that settles the loan leaves it shown as 已结清 for the rest of the visit.
export function LoanPanel(props: Props) {
  const { student, served, onEnd, onReverse } = props;
  const curve = useGaugeCurve();
  const settings = useLoanSettings();
  const done = served.length + served.filter((s) => s.reversed).length;
  const quote = useQuery({ queryKey: ['loan-quote', student.student_no, done], queryFn: () => loanQuote(student.student_no) });
  const [settled, setSettled] = useState<{ loan: LoanDetail; txnId: string } | null>(null);
  const q = quote.data;
  const inactive = INACTIVE[student.status];
  const loan = q?.loan ?? null;
  const shownSettled = settled && served.some((s) => s.txnId === settled.txnId && !s.reversed) ? settled.loan : null;
  const penalty = (l: LoanDetail) => rateText(l.penalty_rate);
  const idle = (left: ReactNode) => (
    <div className="dc-split">
      <section className="dc-stack">{left}</section>
      <Receipt served={served} onEnd={onEnd} onReverse={onReverse} after={null} current={null} />
    </div>
  );

  if (quote.error) return idle(<Notice tone="danger" title="暂时无法读取贷款">请检查网络后再试一次。</Notice>);
  if (!q) return idle(<KvLoading rows={3} />);
  const late = loan?.status === 'overdue' ? overdueText(loan.schedule) : null;
  const card = loan && (
    <>
      <p className="dc-caption">先还清这笔贷款，才能办新贷款或新定期。</p>
      {late && (
        <Notice tone="danger" title="贷款已逾期">
          {late.text}。逾期的本金按罚息计息{settings?.overdueWeek ? `，每满一周再扣 ${settings.overdueWeek} 分` : ''}。
        </Notice>
      )}
      <LoanCard loan={loan} penalty={penalty(loan)} />
      <p className="dc-list-title">还款计划</p>
      <PeriodList schedule={loan.schedule} plan={loan.plan} />
    </>
  );
  const blocked = !loan && (
    q.blocked === 'STUDENT_INACTIVE' ? `${inactive ?? '账户不可办理'}，不能贷款。`
    : q.blocked === 'CREDIT_TOO_LOW' || q.limit === null ? explain('CREDIT_TOO_LOW', { score: q.score, min_score: curve.min ?? 400 }).text
    : null);

  return (
    <>
      <section className="dc-card dc-credit-summary">
        <dl className="dc-kv">
          <div><dt>单笔额度</dt><dd>{q.limit === null ? '不能贷款' : `${formatAmount(q.limit)} HTB`}</dd></div>
          <div><dt>本周贷款利率</dt><dd>{q.rate == null ? '不能贷款' : rateText(q.rate)}</dd></div>
          <div><dt>最长期限</dt><dd>{q.max_weeks} 周</dd></div>
        </dl>
        <div className="dc-credit-summary-gauge"><CreditGauge score={q.score} size="md" limit={q.limit} {...curve} /></div>
      </section>
      {shownSettled && (
        <>
          <Notice tone="success" title="贷款已结清。" />
          <LoanCard loan={shownSettled} penalty={penalty(shownSettled)} />
        </>
      )}
      {loan && inactive ? idle(<>
        {card}
        <Notice title={`${inactive}，不能在柜台还款；每期应还日结束时会从活期自动扣。`} />
      </>)
        : loan ? <LoanRepay key={`${loan.id}-${loan.payments.length}`} {...props} loan={loan} balance={q.balance} top={card}
          onSettled={(l, txnId) => setSettled({ loan: l, txnId })} />
        : blocked ? idle(<Notice tone="danger" title={blocked} />)
        : <NewLoan {...props} q={q} />}
    </>
  );
}

// 这笔贷款: principal, number and plan, status; what is left, the interest so far, this period's payment as the server
// splits it, and the rates.
function LoanCard({ loan, penalty }: { loan: LoanDetail; penalty: string }) {
  const next = loan.next && repaySplit(loan, loan.next.amount);
  return (
    <section className="dc-card dc-stack" aria-label="这笔贷款">
      <div className="dc-list-item">
        <span>贷款 <b>{formatAmount(loan.principal)} HTB</b><small>{loan.loan_no} · {planText(loan.plan, loan.periods)}</small></span>
        {LOAN_TAGS[loan.status]}
      </div>
      <dl className="dc-kv">
        <div><dt>剩余本金</dt><dd>{formatAmount(loan.remaining)} HTB</dd></div>
        <div><dt>已产生利息</dt><dd>{interestText(loan.interest_centi)}</dd></div>
        {loan.next && next && <div><dt>本期应还</dt><dd>{monthDay(loan.next.due_on)} · 本金 {formatAmount(next.principal)} HTB，利息 {formatAmount(next.interest)} HTB</dd></div>}
        <div><dt>周利率</dt><dd>{rateText(loan.rate)}</dd></div>
        {loan.status === 'overdue' && <div className="is-danger"><dt>罚息利率</dt><dd>{penalty}</dd></div>}
      </dl>
    </section>
  );
}

// 新贷款: amount within the limit, purpose, plan and its length (one of loan_quote.periods, 4 by default), the whole
// 还款计划 as loan_preview gives it once the amount and length are set, and into the account or in cash. The sheet lists
// every period of the same plan.
function NewLoan({ q, student, served, onDone, onEnd, onReverse }: Props & { q: LoanQuote }) {
  const stale = useStaleRefusal();
  const options = q.periods;
  const [text, setText] = useState('');
  const [purpose, setPurpose] = useState('');
  const [plan, setPlan] = useState<LoanPlan>('installment');
  const [periods, setPeriods] = useState(options.includes(4) ? 4 : options[0]);
  const [via, setVia] = useState<'account' | 'cash'>('account');
  const [id, setId] = useState(newId);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<Problem>(null);
  const amount = Number(text) || 0;
  const hint = loanAmountHint(amount, q.limit!);
  const due = lastDue(today(), periods);
  const cash = usePayout(via === 'cash' && !hint.error ? amount : 0);
  const payout = cash.plan ? describeCash(cash.plan.counts) : '';
  const cashShort = via === 'cash' && !!amount && !!cash.short;
  const how = `${planText(plan, periods, true)}，${via === 'account' ? '存入账户' : '付现金'}`;
  const balance = q.balance;
  const preview = useQuery({
    queryKey: ['loan-preview', student.student_no, amount, plan, periods],
    enabled: !!amount && !hint.error,
    retry: false,
    queryFn: () => loanPreview(student.student_no, amount, plan, periods),
  });
  const p = !!amount && !hint.error ? preview.data : undefined;
  const ready = !!amount && !hint.error && !!purpose.trim() && !!p;
  const field = plan === 'installment' ? '期数' : '期限';

  async function submit() {
    if (busy) return; // the same id is idempotent on the server too
    setBusy(true);
    setError(null);
    try {
      const r = await openLoan(id, student.student_no, amount, purpose.trim(), plan, periods, via);
      onDone({ label: '贷款', amount: via === 'account' ? amount : null, txnNo: r.txn_no, txnId: r.id, loanId: r.loan.id, type: 'loan',
        detail: via === 'account' ? how : `${planText(plan, periods, true)}，付现金，配钞 ${describeCash(r.denominations ?? {})}` });
      setConfirming(false);
      setText('');
      setPurpose('');
      setId(newId());
    } catch (e) {
      stale(e);
      if (cash.refuse(e)) setConfirming(false);
      else setError(failure(e, via === 'cash' ? 'cash' : undefined).problem);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="dc-split">
        <section className="dc-stack">
          <label className={`dc-field ${hint.error ? 'is-error' : ''}`}>
            <span className="dc-field-label"><Icon name="loan" />贷款金额</span>
            <span className="dc-input-wrap">
              <input autoComplete="off" className="dc-input" inputMode="numeric" value={text} placeholder="请输入金额"
                onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              <span className="dc-input-unit">HTB</span>
            </span>
            <span className="dc-field-hint">{hint.error && <Icon name="warning" />}{hint.text}</span>
          </label>
          <label className="dc-field">
            <span className="dc-field-label"><Icon name="help" />用途</span>
            <span className="dc-input-wrap">
              <input autoComplete="off" className="dc-input" value={purpose} maxLength={30} placeholder="例如：买文具" onChange={(e) => setPurpose(e.target.value)} />
            </span>
            <span className="dc-field-hint">必填，最多 30 字</span>
          </label>
          <fieldset className="dc-seg" aria-label="还款方式">
            {([['installment', '分期还'], ['bullet', '一次还清']] as const).map(([value, label]) => (
              <label key={value}><input type="radio" name="loan-plan" checked={plan === value} onChange={() => setPlan(value)} /><span>{label}</span></label>
            ))}
          </fieldset>
          <div className="dc-field">
            <span className="dc-field-label" id="loan-periods">{field}</span>
            <fieldset className="dc-seg is-short" aria-labelledby="loan-periods">
              {options.map((n) => (
                <label key={n}>
                  <input type="radio" name="loan-periods" checked={periods === n} onChange={() => setPeriods(n)} />
                  <span>{n} {plan === 'installment' ? '期' : '周'}</span>
                </label>
              ))}
            </fieldset>
            <span className="dc-field-hint">{plan === 'installment' ? `每周一期，最后一期 ${due}` : `${due} 一次还清`}</span>
          </div>
          {!!amount && !hint.error && (
            <>
              {(preview.isError || !p) && <p className="dc-list-title">还款计划</p>}
              {preview.isError ? (
                <Notice tone="danger" title="暂时无法算出还款计划"
                  actions={<button className="dc-btn dc-btn-secondary dc-btn-sm" type="button" onClick={() => preview.refetch()}>重试</button>}>
                  {failure(preview.error).problem.text}
                </Notice>
              ) : !p ? <KvLoading rows={3} card={false} /> : (
                <>
                  <PlanTable key={`${plan}-${periods}`} p={p} fold />
                  <dl className="dc-kv">
                    <div><dt>本金</dt><dd>{formatAmount(p.principal)}<small> HTB</small></dd></div>
                    <div><dt>估算利息</dt><dd>{about(p.interest_centi)}<small> HTB</small></dd></div>
                    <div className="is-total"><dt>应还合计</dt><dd>{about(p.principal * 100 + p.interest_centi)}<small> HTB</small></dd></div>
                    <div><dt>最后一期</dt><dd>{monthDay(p.last_due_on)}</dd></div>
                  </dl>
                </>
              )}
            </>
          )}
          <div className="dc-choices dc-kind-withdraw" role="radiogroup" aria-label="放款方式">
            {([['account', '存入账户', `活期 +${formatAmount(amount)} HTB`], ['cash', '付现金', '按面额配钞']] as const).map(([value, name, note]) => (
              <label key={value} className="dc-choice">
                <input type="radio" name="loan-via" checked={via === value} onChange={() => setVia(value)} />
                <span><b>{name}</b><small>{note}</small></span>
              </label>
            ))}
          </div>
          {via === 'cash' && !!amount && !hint.error && <PayoutPreview payout={cash} kind="dc-kind-withdraw" />}
        </section>
        <Receipt served={served} onEnd={onEnd} onReverse={onReverse} after={via === 'account' ? balance + amount : balance}
          current={amount ? { label: '贷款', detail: how, amount: via === 'account' ? formatSigned(amount) : `现金 ${formatAmount(amount)}` } : null} />
      </div>
      {error && !confirming && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
      <Bar busy={busy} ready={ready && (via === 'account' || cash.ready)} onClick={() => { setError(null); setConfirming(true); }}
        label={busy ? '正在放款' : cashShort ? '零钱不够' : '放款'}
        totalLabel="贷款" total={amount} note={amount ? (via === 'account' ? `存入后余额 ${formatAmount(balance + amount)} HTB` : payout && !cashShort ? `配钞 ${payout}` : undefined) : undefined} />
      {confirming && p && (
        <ConfirmSheet title={`给${student.name}放款 ${formatAmount(amount)} HTB？`} confirm="确认放款" busy={busy}
          onConfirm={submit} onClose={() => { setConfirming(false); setError(null); }}>
          <Summary rows={[
            ['用途', purpose.trim()], ['还款方式', planText(plan, periods)], ['周利率', `${rateText(p.rate)}（还清前不变）`],
            ['放款方式', via === 'account' ? `存入账户，活期 ${formatAmount(balance)} → ${formatAmount(balance + amount)} HTB` : `付现金，配钞 ${payout}`],
          ]} />
          <PlanTable p={p} />
          <p className="dc-caption">利息按天算，提前还就少付。逾期部分按罚息 {rateText(p.penalty_rate)} 计息，并扣信用分。</p>
          {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
        </ConfirmSheet>
      )}
    </>
  );
}

// 还款: the amount (this period's payment by default; in cash, the notes counted), from the account or in cash, split as
// the server pays it: the interest's whole HTB first, then the principal.
function LoanRepay({ loan, balance, top, student, served, onDone, onEnd, onReverse, onSettled }: Props & {
  loan: LoanDetail; balance: number; top: ReactNode; onSettled: (l: LoanDetail, txnId: string) => void;
}) {
  const stale = useStaleRefusal();
  const { denominations } = useSettings();
  const payoff = loan.payoff!;
  const [text, setText] = useState(String(loan.next?.amount ?? payoff));
  const [payment, setPayment] = useState<'account' | 'cash'>('account');
  const [counts, setCounts] = useState<Counts>({});
  const [id] = useState(newId); // the panel draws a new form for each repayment
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<Problem>(null);
  const amount = payment === 'cash' ? cashTotal(counts) : Number(text) || 0;
  const problem = amount ? repayProblem({ ...loan, payoff }, amount, payment, balance) : null;
  const split = repaySplit(loan, amount);
  const after = payment === 'account' ? balance - amount : balance;
  const what = `利息 ${formatAmount(split.interest)}，本金 ${formatAmount(split.principal)}`;

  async function submit() {
    if (busy) return; // the same id is idempotent on the server too
    setBusy(true);
    setError(null);
    try {
      const r = await repayLoan(id, loan.id, amount, payment, payment === 'cash' ? nonEmpty(counts) : undefined);
      const paid = r.loan.payments.find((x) => x.txn_id === r.id) ?? split;
      onDone({ label: '还款', amount: payment === 'account' ? -amount : null, txnNo: r.txn_no, txnId: r.id, loanId: loan.id, type: 'repay',
        detail: `利息 ${formatAmount(paid.interest)}，本金 ${formatAmount(paid.principal)}${payment === 'cash' ? `，现金 ${describeCash(counts)}` : ''}` });
      if (r.loan.status === 'closed') onSettled(r.loan, r.id);
      setConfirming(false);
    } catch (e) {
      stale(e);
      setError(failure(e).problem);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="dc-split">
        <section className="dc-stack">
          {top}
          <p className="dc-list-title">还款</p>
          <label className={`dc-field ${problem ? 'is-error' : ''}`}>
            <span className="dc-field-label"><Icon name="loan" />还款金额</span>
            <span className="dc-input-wrap">
              <input autoComplete="off" className="dc-input" inputMode="numeric" value={payment === 'cash' ? String(amount) : text} readOnly={payment === 'cash'}
                placeholder="请输入金额" onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              <span className="dc-input-unit">HTB</span>
            </span>
            <span className="dc-field-hint">
              {problem ? <><Icon name="warning" />{problem}</> : `${loan.next ? `本期应还 ${formatAmount(loan.next.amount)} HTB · ` : ''}全部结清 ${formatAmount(payoff)} HTB`}
            </span>
          </label>
          <fieldset className="dc-seg" aria-label="付款方式">
            {([['account', '从账户扣'], ['cash', '交现金']] as const).map(([value, label]) => (
              <label key={value}><input type="radio" name="repay-payment" checked={payment === value} onChange={() => setPayment(value)} /><span>{label}</span></label>
            ))}
          </fieldset>
          {payment === 'account' ? !problem && <p className="dc-caption">活期 {formatAmount(balance)} → {formatAmount(after)} HTB</p>
            : <CashCounter faces={denominations} counts={counts} onChange={setCounts} kind="dc-kind-withdraw" />}
        </section>
        <Receipt served={served} onEnd={onEnd} onReverse={onReverse} after={after}
          current={amount && !problem ? { label: '还款', detail: what, amount: payment === 'account' ? formatSigned(-amount) : `现金 ${formatAmount(amount)}` } : null} />
      </div>
      {error && !confirming && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
      <Bar busy={busy} ready={!!amount && !problem} onClick={() => { setError(null); setConfirming(true); }} label={busy ? '正在还款' : '确认还款'}
        totalLabel="还款" total={amount} note={payment === 'account' && amount ? `还款后余额 ${formatAmount(after)} HTB` : undefined} />
      {confirming && (
        <ConfirmSheet title={`${student.name}还款 ${formatAmount(amount)} HTB？`} confirm="确认还款" busy={busy}
          onConfirm={submit} onClose={() => { setConfirming(false); setError(null); }}>
          <Summary rows={[
            ['先付利息', `${formatAmount(split.interest)} HTB`], ['再还本金', `${formatAmount(split.principal)} HTB`],
            ['还后剩余本金', `${formatAmount(loan.remaining - split.principal)} HTB`],
            ['付款方式', payment === 'account' ? `从账户扣，活期 ${formatAmount(balance)} → ${formatAmount(after)} HTB` : `交现金，${describeCash(counts)}`],
          ]} />
          {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
        </ConfirmSheet>
      )}
    </>
  );
}

export type Product = { id: string; name: string; price: number; stock: number; image_path: string | null };
const imageUrl = (path: string) => supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;

// The products to pick (one more with each tap, none past its stock) and the picked ones with their QtyStepper, as
// 兑换 at the counter and in 补录 has them. `cart` is the quantity by product id. `edit`: correcting a 兑换, whose own goods
// come back to stock first, so `stock` is what may be taken (可兑), not what is on the shelf.
export function ProductPicker({ products, cart, onChange, edit = false }: {
  products: Product[]; cart: Record<string, number>; onChange: (c: Record<string, number>) => void; edit?: boolean;
}) {
  const left = (n: number) => (edit ? `可兑 ${n} 件` : n ? `库存 ${n}` : '已售罄');
  const lines = products.filter((p) => cart[p.id]).map((p) => ({ ...p, qty: cart[p.id] }));
  const setQty = (p: Product, n: number) => onChange({ ...cart, [p.id]: Math.max(0, Math.min(p.stock, n)) });
  return (
    <>
      <div className="dc-tiles">
        {products.map((p) => (
          <button key={p.id} type="button" className="dc-tile dc-kind-exchange" disabled={!p.stock} onClick={() => setQty(p, (cart[p.id] ?? 0) + 1)}
            style={p.stock ? undefined : { opacity: 0.5, cursor: 'not-allowed' }}
            aria-label={`${p.name}，${p.price} HTB，${left(p.stock)}`}>
            <span className="dc-tile-icon">
              {p.image_path ? <img src={imageUrl(p.image_path)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
                : <Icon name="exchange" />}
            </span>
            {p.name}
            <small>{p.price} HTB · {left(p.stock)}</small>
          </button>
        ))}
      </div>
      {lines.length > 0 && (
        <>
          <h2 className="heading is-section">已选商品</h2>
          <div className="dc-denoms dc-kind-exchange">
            {lines.map((l) => (
              <div key={l.id} className="dc-qty is-product is-filled">
                <div className="dc-qty-head">
                  <span className="dc-qty-name">{l.name}</span>
                  <QtySum amount={l.price * l.qty} />
                </div>
                <div className="dc-qty-ctrl">
                  <button className="dc-qty-btn" type="button" aria-label={`减少一件${l.name}`} onClick={() => setQty(l, l.qty - 1)}><Icon name="minus" /></button>
                  <input autoComplete="off" className="dc-qty-input" readOnly aria-label={`${l.name}数量`} value={l.qty} />
                  <button className="dc-qty-btn" type="button" aria-label={`增加一件${l.name}`} disabled={l.qty >= l.stock} onClick={() => setQty(l, l.qty + 1)}><Icon name="plus" /></button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

// 兑换: pick products, then pay from the account or in cash with change worked out.
export function ShopPanel({ student, served, onDone, onEnd, onReverse }: Props) {
  const { denominations } = useSettings();
  const products = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('id,name,price,stock,image_path').eq('listed', true)
        .order('category').order('name');
      if (error) throw error;
      return data as Product[];
    },
  });
  const stale = useStaleRefusal();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [payment, setPayment] = useState<'account' | 'cash'>('account');
  const [received, setReceived] = useState<Counts>({});
  const [id, setId] = useState(newId);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<Problem>(null);

  const list = products.data ?? [];
  const lines = list.filter((p) => cart[p.id]).map((p) => ({ ...p, qty: cart[p.id] }));
  const due = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const paid = cashTotal(received);
  const change = Math.max(paid - due, 0);
  const items = lines.map((l) => `${l.name} × ${l.qty}`).join('、');
  const balance = student.balance ?? 0;
  // The change comes out of the box once the student's notes are in it.
  const preview = usePayout(payment === 'cash' && paid >= due ? change : 0, received);
  const changeNotes = preview.plan ? describeCash(preview.plan.counts) : '';
  const changeShort = payment === 'cash' && change > 0 && !!preview.short;
  const problem =
    !lines.length ? '请选择商品'
    : payment === 'account' && due > balance ? `余额不足，还差 ${formatAmount(due - balance)} HTB`
    : payment === 'cash' && paid < due ? `收款不足，还差 ${formatAmount(due - paid)} HTB`
    : null;

  async function submit() {
    if (busy) return; // the same id is idempotent on the server too
    setBusy(true);
    setError(null);
    try {
      const result = await purchase(id, student.student_no, lines.map((l) => ({ product_id: l.id, qty: l.qty })), payment,
        payment === 'cash' ? nonEmpty(received) : undefined);
      onDone(payment === 'account'
        ? { label: `兑换 ${items}`, detail: '账户支付', amount: -due, txnNo: result.txn_no, txnId: result.id }
        : { label: `兑换 ${items}`, amount: null, txnNo: result.txn_no, txnId: result.id,
            detail: `现金收 ${formatAmount(paid)} HTB，找零 ${formatAmount(change)} HTB（${describeCash(result.change_given ?? {}) || '不用找零'}）` });
      setCart({});
      setPayment('account');
      setReceived({});
      setId(newId());
    } catch (e) {
      stale(e);
      const { err, problem } = failure(e, payment === 'cash' ? 'change' : undefined);
      if (!preview.refuse(e)) setError(problem);
      if (err.code === 'OUT_OF_STOCK' || err.code === 'PRODUCT_UNLISTED' || err.code === 'PRODUCT_NOT_FOUND') products.refetch();
    } finally {
      setBusy(false);
      setConfirming(false);
      products.refetch();
    }
  }

  return (
    <>
      <div className="dc-split">
        <section className="dc-stack">
          <h2 className="heading">选择商品</h2>
          {products.error ? <Notice tone="danger" title="暂时无法读取商品">请检查网络后重试。</Notice> : products.isPending ? <TilesLoading />
            : <ProductPicker products={list} cart={cart} onChange={setCart} />}
          {lines.length > 0 && (
            <>
              <h2 className="heading is-section">付款方式</h2>
              <div className="dc-choices dc-kind-exchange" role="radiogroup" aria-label="付款方式">
                {([['account', 'savings', '账户扣款', `可用余额 ${formatAmount(balance)} HTB`], ['cash', 'coin', '现金支付', '收款并找零']] as const)
                  .map(([value, icon, name, note]) => (
                    <label key={value} className="dc-choice">
                      <input type="radio" name="payment" checked={payment === value} onChange={() => setPayment(value)} />
                      <span className="dc-choice-icon"><Icon name={icon} /></span>
                      <span><b>{name}</b><small>{note}</small></span>
                    </label>
                  ))}
              </div>
              {payment === 'cash' && (
                <>
                  <h2 className="heading is-section">录入收到的现金</h2>
                  <CashCounter faces={denominations} counts={received} onChange={setReceived} kind="dc-kind-exchange" />
                  {change > 0 && paid >= due && <PayoutPreview payout={preview} kind="dc-kind-exchange" />}
                </>
              )}
            </>
          )}
        </section>
        <Receipt served={served} onEnd={onEnd} onReverse={onReverse} after={payment === 'account' ? Math.max(balance - due, 0) : balance}
          current={lines.length ? {
            label: `兑换 ${items}`,
            detail: payment === 'account' ? '账户支付'
              : `现金收 ${formatAmount(paid)} HTB${change && changeNotes && !changeShort ? `，找零 ${changeNotes}` : ''}`,
            amount: payment === 'account' ? formatSigned(-due) : '现金',
          } : null} />
      </div>
      {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
      <Bar busy={busy} ready={!problem && (payment === 'account' || !change || preview.ready)} onClick={() => setConfirming(true)}
        label={busy ? '正在兑换' : problem ?? (changeShort ? '零钱不够' : `确认兑换 ${formatAmount(due)} HTB`)}
        totalLabel="应付" total={due} note={payment === 'cash' && change > 0 && `找零 ${formatAmount(change)} HTB`} />
      {confirming && (
        <ConfirmSheet title={`为${student.name}兑换 ${formatAmount(due)} HTB 的商品？`} text="请核对商品和付款方式，确认后把商品交给学生。"
          confirm="确认兑换" busy={busy} onConfirm={submit} onClose={() => setConfirming(false)}>
          <Summary rows={[
            ['学生', `${student.name} · 学号 ${student.student_no}`], ['商品', items], ['应付', `${formatAmount(due)} HTB`],
            ...(payment === 'account'
              ? [['付款方式', '账户扣款'], ['扣款后余额', `${formatAmount(Math.max(balance - due, 0))} HTB`]] as [string, string][]
              : [['付款方式', '现金支付'], ['收款', `${formatAmount(paid)} HTB`],
                  ['找零', change ? `${formatAmount(change)} HTB（${changeNotes}）` : '不用找零']] as [string, string][]),
          ]} />
        </ConfirmSheet>
      )}
    </>
  );
}

const HISTORY = 10;
// corrects_no and corrected_no: 更正自 and 已更正为 of an 编辑 (PHASE-2.md §10.11).
type HistoryRow = Omit<TxnRow, 'txn_items'> & {
  seq: number; txn_no: string; balance_after: number; operator: string; items: { name: string; qty: number }[]; corrects_no: string | null; corrected_no: string | null;
};

const QUERY_KINDS = [['deposit', '存款'], ['withdraw', '取款'], ['purchase', '兑换'], ['adjust', '调账'], ['reversal', '冲正'], ['salary', '工资'], ['interest', '利息'], ['opening', '期初']] as const;

// 查询: the student's account totals and every transaction, also other tellers' and earlier days', newest first,
// ten at a time (student_txns), filtered as 流水 is: the days, a 时段, the types, and words of a 交易号 or a product.
// It takes the whole width; the 办理单 is back with the next business. Read again after each business of the visit.
export function QueryPanel({ student, served }: Props) {
  const done = served.length + served.filter((s) => s.reversed).length;
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const account = useQuery({
    queryKey: ['counter-account', student.student_no, done],
    queryFn: async () => {
      const { data, error } = await supabase.from('accounts').select('balance,total_in,total_out,total_spent,term_total').eq('student_no', student.student_no).single();
      if (error) throw error;
      return data;
    },
  });
  const badTime = wrongTimes(filter);
  const history = useInfiniteQuery({
    queryKey: ['counter-history', student.student_no, done, filter],
    enabled: !badTime,
    initialPageParam: null as number | null,
    getNextPageParam: (last: HistoryRow[]) => (last.length === HISTORY ? last[last.length - 1].seq : undefined),
    queryFn: ({ pageParam }) => call<HistoryRow[]>('student_txns', {
      p_student_no: student.student_no, p_before: pageParam, p_limit: HISTORY, p_from: filter.from || null, p_to: filter.to || null,
      p_time_from: filter.timeFrom || null, p_time_to: filter.timeTo || null, p_types: filter.kinds.length ? filter.kinds : null,
      p_search: filter.text.trim() || null,
    }),
  });
  const rows = history.data?.pages.flat();
  const a = account.data;
  const fresh = useNewRows(rows?.map((r) => r.id), JSON.stringify(filter));
  return (
    <section className="dc-stack dc-enter" aria-label="账户查询">
      {a ? (
        <Stats items={[['当前余额', formatAmount(a.balance), 'HTB'], ['累计存入', formatAmount(a.total_in), 'HTB'],
          ['累计取出', formatAmount(a.total_out), 'HTB'], ['累计账户兑换', formatAmount(a.total_spent), 'HTB'], ['定期合计', formatAmount(a.term_total), 'HTB'],
          ['贷款剩余', formatAmount(student.loan_remaining ?? 0), 'HTB']]} />
      ) : account.error ? <Notice tone="danger" title="暂时无法读取账户">请检查网络后再试一次。</Notice> : <KvLoading rows={2} />}
      <FilterBar label="筛选交易记录" placeholder="搜索交易号或商品" value={filter} onChange={setFilter} kinds={QUERY_KINDS} />
      {badTime ? <Notice tone="danger" title="时段有误">结束时间要晚于开始时间。</Notice>
        : history.error && !rows ? <Notice tone="danger" title="暂时无法读取交易记录">请检查网络后再试一次。</Notice>
        : !rows ? <TxnListLoading />
        : rows.length ? (
          <ul className="dc-txns" aria-label="交易记录">
            {rows.map((r) => {
              const t = toTxn({ ...r, txn_items: r.items });
              return (
                <li key={r.id} className={`dc-txn ${t.kind} ${fresh.has(r.id) ? 'is-new' : ''}`} style={r.status === 'reversed' ? { opacity: 0.6 } : undefined}>
                  <span className="dc-txn-icon"><Icon name={t.icon} /></span>
                  <div className="dc-txn-main">
                    <div className="dc-txn-title">{t.title}</div>
                    <div className="dc-txn-time">{t.time}{t.entered && ` · ${t.entered}`} · 经办人 {r.operator}</div>
                    <div className="dc-txn-time">
                      交易号 {r.txn_no} · {r.entered_at ? '录入时的余额' : '办理后余额'} {formatAmount(r.balance_after)} HTB
                      {r.corrects_no && ` · 更正自 ${r.corrects_no}`}{r.corrected_no && ` · 已更正为 ${r.corrected_no}`}
                    </div>
                  </div>
                  <div className={`dc-txn-amount ${signClass(t.amount)}`}>
                    {t.amount ? formatSigned(t.amount) : formatAmount(t.paid)}<small>{t.note}</small>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="dc-top-sub">{filtered(filter) ? '没有符合条件的交易记录。' : '还没有交易记录。'}</p>}
      {history.isFetchingNextPage && <TxnListLoading rows={2} />}
      {history.error && rows && <Notice tone="danger" title="暂时无法读取更多记录">请检查网络后再试一次。</Notice>}
      {history.hasNextPage && !history.isFetchingNextPage && (
        <button className="dc-btn dc-btn-secondary dc-btn-block" type="button" onClick={() => history.fetchNextPage()}>加载更多</button>
      )}
    </section>
  );
}
