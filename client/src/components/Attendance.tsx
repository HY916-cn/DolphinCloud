import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { bindSalaryAccount, SHIFT_STATUS, SHIFTS, usePayroll, useSalaryRates, useShifts, weekOf, type Payroll, type Shift, type ShiftRow } from '@/lib/attendance';
import { useDutyHistory, type DutyEntry } from '@/lib/duty';
import { AppError, explain } from '@/lib/errors';
import { dutySpan, formatAmount, formatTime, shiftAt, shiftDay } from '@/lib/format';
import { call } from '@/lib/rpc';
import { earned, shiftState, type PaidRole } from '@/lib/salary';
import { Summary } from './Counter';
import { PastSummarySheet } from './Duty';
import { DatePicker, formatDate, today } from './DatePicker';
import { Stats } from './Report';
import { ConfirmSheet } from './Sheet';
import { ListLoading } from './Skeleton';
import { Toast } from './Toast';
import { Icon, Notice } from './ui';

const WEEK = '一二三四五六日';
const ORDER: Shift[] = ['am', 'pm'];
// Every refusal here is about attendance and pay, which the error texts are told (`payroll`).
const failure = (e: unknown) => (e instanceof AppError ? explain(e.code, { ...e.detail, payroll: true }) : explain(''));

// 已作废 (is-void) for a voided shift, 未通过 for one rejected at review.
export const statusWord = (row: ShiftRow) => { const s = shiftState(row); return s === 'void' ? '已作废' : SHIFT_STATUS[s]; };
export const shiftWords = (shift: Shift, row?: ShiftRow) => `${SHIFTS[shift]}${row ? statusWord(row) : '未上班'}`;

// A shift's state as a small mark: 中 / 下, coloured by its status, with the words for screen readers beside it;
// `open` marks an empty shift that can be signed in now (可签到).
export function ShiftMark({ shift, row, open = false }: { shift: Shift; row?: ShiftRow; open?: boolean }) {
  return <i className={`dc-shift is-${row ? shiftState(row) : open ? 'open' : 'none'}`}>{shift === 'am' ? '中' : '下'}</i>;
}

const LEGEND = [['confirmed', SHIFT_STATUS.confirmed], ['pending', SHIFT_STATUS.pending], ['rejected', SHIFT_STATUS.rejected], ['void', '已作废'], ['none', '未上班']];
// `open` adds 可签到, on a page where empty shifts can be signed in.
export function ShiftLegend({ open = false }: { open?: boolean }) {
  return (
    <p className="dc-shift-legend" aria-hidden="true">
      {(open ? [...LEGEND, ['open', '可签到']] : LEGEND).map(([s, word]) => <span key={s}><i className={`dc-shift is-${s}`}>中</i>{word}</span>)}
    </p>
  );
}

const md = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8))}日`;

// The week shown (Monday to Sunday): the weeks before and after, any day's week from the calendar, and back to 本周.
// `children` go at the row's end.
export function WeekBar({ monday, onMonday }: { monday: string; onMonday: (monday: string) => void }) {
  const now = today();
  const sunday = shiftDay(monday, 6);
  return (
    <div className="dc-weekbar">
      <button className="dc-icon-btn" type="button" aria-label="上一周" onClick={() => onMonday(shiftDay(monday, -7))}><Icon name="back" /></button>
      <DatePicker bare label="选择日期，显示它所在的一周" value={monday} max={now} rule="选一天，显示它所在的一周"
        shown={`${md(monday)} – ${md(sunday)}`} onChange={(d) => onMonday(weekOf(d)[0])} />
      <button className="dc-icon-btn" type="button" aria-label="下一周" disabled={sunday >= now} onClick={() => onMonday(shiftDay(monday, 7))}><Icon name="next" /></button>
      {monday !== weekOf(now)[0] && <button className="dc-btn dc-btn-ghost dc-btn-sm" type="button" onClick={() => onMonday(weekOf(now)[0])}>本周</button>}
    </div>
  );
}

// One teller's week: a row per day with its 中午班 and 下午班, each with its status, when it was signed and its pay.
export function WeekShifts({ monday, rows, names }: { monday: string; rows: ShiftRow[]; names?: Map<string, string> }) {
  const now = today();
  const cell = (shift: Shift, r?: ShiftRow) => {
    if (!r) return <span className="dc-week-cell"><ShiftMark shift={shift} /><span className="dc-top-sub">未上班</span></span>;
    const makeup = r.signed_by !== r.user_id;
    return (
      <span className="dc-week-cell">
        <ShiftMark shift={r.shift} row={r} />
        <span>{statusWord(r)}<small>{makeup ? `${names?.get(r.signed_by) ?? '银行管理员'}签到` : `${formatTime(r.signed_at).split(' ')[1]} ${r.role === 'teller' ? '打卡' : '签到'}`}
          {r.note && ` · ${r.note}`}{r.pay != null && ` · 已发 ${r.pay} HTB`}</small></span>
      </span>
    );
  };
  return (
    <div className="dc-card">
      <div className="dc-table-scroll">
        <table className="dc-table dc-week" aria-label="本周班次">
          <thead><tr><th scope="col">日期</th><th scope="col">{SHIFTS.am}</th><th scope="col">{SHIFTS.pm}</th></tr></thead>
          <tbody>
            {Array.from({ length: 7 }, (_, i) => shiftDay(monday, i)).filter((d) => d <= now).map((d) => (
              <tr key={d} aria-label={`${md(d)} 星期${WEEK[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7]}：${ORDER.map((s) => shiftWords(s, rows.find((r) => r.day === d && r.shift === s))).join('，')}`}>
                <td className={d === now ? 'is-today' : undefined}>周{WEEK[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7]}<small>{md(d)}</small></td>
                {ORDER.map((s) => <td key={s}>{cell(s, rows.find((r) => r.day === d && r.shift === s))}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ShiftLegend />
    </div>
  );
}

// One day's two shifts: status, when and by whom it was signed in, the bank admin's note, and whether it was paid.
// `action` adds the bank admin's button to each shift; `shifts` limits it to one of them.
export function DayShifts({ day, rows, names, shifts = ORDER, action }: {
  day: string; rows: ShiftRow[]; names?: Map<string, string>; shifts?: Shift[]; action?: (shift: Shift, row?: ShiftRow) => ReactNode;
}) {
  return (
    <div>
      <p className="dc-list-title">{formatDate(day)}</p>
      <ul className="dc-list" aria-label={`${day} 的班次`}>
        {shifts.map((s) => {
          const r = rows.find((x) => x.day === day && x.shift === s);
          const makeup = r && r.signed_by !== r.user_id;
          return (
            <li key={s} className="dc-shift-row">
              <ShiftMark shift={s} row={r} />
              <span className="dc-shift-main">
                <b>{SHIFTS[s]} · {r ? statusWord(r) : '未上班'}</b>
                {r && (
                  <small className="dc-top-sub">
                    {makeup ? `${names?.get(r.signed_by) ?? '银行管理员'}签到 ${formatTime(r.signed_at)}` : `${formatTime(r.signed_at)} ${r.role === 'teller' ? '打卡' : '签到'}`}
                    {r.note && ` · ${r.note}`}{r.pay != null && ` · 已发工资 ${r.pay} HTB`}
                  </small>
                )}
              </span>
              {action?.(s, r)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// 工资账户 on 我的 (design system SettingsPage 工作人员的“我的”): where one's own pay goes, bound or changed (更换) in a
// sheet with the student's password, for every counted identity (teller, accountant, storekeeper, president).
export function PayAccount({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const payroll = usePayroll();
  const mine = payroll.data?.find((p) => p.user_id === userId);
  const [open, setOpen] = useState(false);
  const [no, setNo] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; text: string } | null>(null);
  const [toast, setToast] = useState(false);

  async function bind() {
    setBusy(true);
    setError(null);
    try {
      await bindSalaryAccount(userId, no.trim(), password);
      await queryClient.invalidateQueries({ queryKey: ['payroll'] });
      setOpen(false);
      setToast(true);
    } catch (err) {
      setError(failure(err));
    } finally {
      setPassword('');
      setBusy(false);
    }
  }

  return (
    <section className="dc-stack" aria-label="工资账户">
      <p className="dc-list-title">工资账户</p>
      <div className="dc-card dc-duty">
        <span className="dc-duty-main">
          <b>{payroll.isPending ? '正在读取…' : payroll.isError ? '暂时无法读取工资账户'
            : mine?.account ? `学号 ${mine.account}${mine.students ? ` · ${mine.students.name}` : ''}` : '还没有绑定工资账户'}</b>
          <small className="dc-top-sub">{mine?.account ? '工资按身份和班次发到这个账户' : '绑定后才能参与考勤、领取工资'}</small>
        </span>
        <button className="dc-btn dc-btn-secondary" type="button" disabled={!payroll.data}
          onClick={() => { setNo(''); setError(null); setOpen(true); }}>{mine?.account ? '更换' : '绑定'}</button>
      </div>
      {open && (
        <ConfirmSheet title="绑定工资账户" text="工资会存进这个学生账户。需要账户本人的密码，确认是本人的账户。" confirm="绑定" busy={busy}
          ready={!!no.trim() && !!password} onClose={() => setOpen(false)} onConfirm={bind}>
          <div className="dc-stack">
            {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
            <label className="dc-field">
              <span className="dc-field-label"><Icon name="me" />学号</span>
              <span className="dc-input-wrap"><input className="dc-input" inputMode="numeric" autoComplete="off" value={no} onChange={(e) => setNo(e.target.value)} /></span>
            </label>
            <label className="dc-field">
              <span className="dc-field-label"><Icon name="lock" />这位学生的密码</span>
              <span className="dc-input-wrap"><input className="dc-input" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} /></span>
              <span className="dc-field-hint">连续输错 5 次，该学生账号会锁定 15 分钟</span>
            </label>
          </div>
        </ConfirmSheet>
      )}
      {toast && <Toast text="已绑定" onDone={() => setToast(false)} />}
    </section>
  );
}

// 签到 on 我的 (accountant, storekeeper, president; design system SettingsPage): the shift of now (中午班 before 13:30)
// and how it stands, or 签到 to sign in to it, waiting for the bank admin's review. Without a bound 工资账户 or while
// not counted the button is off and says why; a refusal shows above the card, and one for a shift already recorded
// reads the card again.
export function SignIn({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const day = today();
  const shift = shiftAt(new Date());
  const payroll = usePayroll();
  const shifts = useShifts(day, day, userId);
  const mine = payroll.data?.find((p) => p.user_id === userId);
  const row = shifts.data?.find((r) => r.shift === shift);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; text: string } | null>(null);
  const [toast, setToast] = useState(false);
  const why = !mine?.account ? '先绑定工资账户，再签到。' : !mine.attendance ? '还没有参与考勤，请银行管理员开启后再签到。' : null;

  async function sign() {
    setBusy(true);
    setError(null);
    try {
      await call('sign_in_attendance', {});
      setToast(true);
    } catch (err) {
      setError(err instanceof AppError ? explain(err.code, { ...err.detail, payroll: true, sign: true }) : explain(''));
    } finally {
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['attendance'] }), queryClient.invalidateQueries({ queryKey: ['payroll'] })]);
      setBusy(false);
    }
  }

  return (
    <section className="dc-stack" aria-label="签到">
      {error && <Notice tone="danger" title={error.title}>{error.text}</Notice>}
      <div className="dc-card dc-duty">
        {payroll.isError || shifts.isError ? (
          <span className="dc-duty-main"><b>暂时无法读取签到</b><small className="dc-top-sub">请检查网络后刷新页面。</small></span>
        ) : !payroll.data || !shifts.data ? (
          <span className="dc-duty-main"><b>正在读取…</b></span>
        ) : row ? (
          <span className="dc-duty-main">
            <b>{SHIFTS[shift]} <ShiftMark shift={shift} row={row} /> {statusWord(row)}</b>
            <small className="dc-top-sub">{formatTime(row.signed_at)} 签到</small>
          </span>
        ) : (
          <>
            <span className="dc-duty-main">
              <b>{SHIFTS[shift]} · 还没有签到</b>
              <small className="dc-top-sub">{why ?? '签到后由银行管理员审查，通过后计入工资。'}</small>
            </span>
            <button className={`dc-btn dc-btn-primary ${busy ? 'is-loading' : ''}`} type="button" disabled={!!why || busy} onClick={sign}>
              <Icon name="check" />签到
            </button>
          </>
        )}
      </div>
      {toast && <Toast text="已签到，等银行管理员审查" onDone={() => setToast(false)} />}
    </section>
  );
}

// 工资账户: the student account a staff member's pay goes to, bound with that account's password, by them or by the
// bank admin or sysadmin for them. A counted one changes it by binding another; unbinding waits until they are not.
// `readOnly` (a president): the account, without changing it.
// `admin`: the bank admin or the sysadmin binds without the student's password (PHASE-2.md §5.2).
export function SalaryAccount({ userId, payroll, readOnly, admin }: { userId: string; payroll?: Payroll; readOnly?: boolean; admin?: boolean }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [no, setNo] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [unbinding, setUnbinding] = useState(false);
  const [result, setResult] = useState<{ tone: 'success' | 'danger'; title: string; text: string } | null>(null);
  const account = payroll?.account;
  const done = () => queryClient.invalidateQueries({ queryKey: ['payroll'] });

  async function bind(e: FormEvent) {
    e.preventDefault();
    if (busy || !no.trim() || (!admin && !password)) return;
    setBusy(true);
    try {
      const r = await bindSalaryAccount(userId, no.trim(), admin ? null : password);
      setResult({ tone: 'success', title: '工资账户已绑定', text: `工资将发到 ${r.name}（学号 ${no.trim()}）的账户。` });
      setEditing(false);
      setNo('');
      await done();
    } catch (err) {
      setResult({ tone: 'danger', ...failure(err) });
    } finally {
      setPassword('');
      setBusy(false);
    }
  }

  async function unbind() {
    setUnbinding(false);
    try {
      await call('unbind_salary_account', { p_user_id: userId });
      setResult({ tone: 'success', title: '已解除绑定', text: '绑定新的工资账户之前，工资暂不发放。' });
      await done();
    } catch (err) {
      setResult({ tone: 'danger', ...failure(err) });
    }
  }

  return (
    <section className="dc-stack" aria-label="工资账户">
      <p className="dc-list-title">工资账户</p>
      {result && <Notice tone={result.tone} title={result.title}>{result.text || undefined}</Notice>}
      <div className="dc-card dc-stack">
        {readOnly && !account ? (
          <p className="dc-top-sub">还没有绑定工资账户，工资暂不发放。</p>
        ) : account && !editing ? (
          <>
            <Summary rows={[...(payroll?.students ? [['学生', payroll.students.name] as [string, string]] : []), ['学号', account]]} />
            {!readOnly && <div className="dc-duty-actions">
              <button className="dc-btn dc-btn-secondary" type="button" onClick={() => { setResult(null); setEditing(true); }}>更换账户</button>
              {!payroll?.attendance && <button className="dc-btn dc-btn-ghost is-danger" type="button" onClick={() => setUnbinding(true)}>解除绑定</button>}
            </div>}
          </>
        ) : (
          <form className="dc-stack" onSubmit={bind} noValidate aria-label="绑定工资账户">
            <p className="dc-top-sub">{account ? '' : '还没有绑定工资账户，工资暂不发放。'}输入要收工资的学生账户的学号{admin ? '' : '和登录密码'}。</p>
            <label className="dc-field">
              <span className="dc-field-label"><Icon name="me" />学号</span>
              <span className="dc-input-wrap"><input className="dc-input" inputMode="numeric" autoComplete="off" value={no} onChange={(e) => setNo(e.target.value)} /></span>
            </label>
            {!admin && (
              <label className="dc-field">
                <span className="dc-field-label"><Icon name="lock" />该学生账户的密码</span>
                <span className="dc-input-wrap"><input className="dc-input" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} /></span>
                <span className="dc-field-hint">连续输错 5 次，该学生账号会锁定 15 分钟</span>
              </label>
            )}
            <div className="dc-duty-actions">
              {account && <button className="dc-btn dc-btn-ghost" type="button" onClick={() => setEditing(false)}>取消</button>}
              <button className={`dc-btn dc-btn-primary ${busy ? 'is-loading' : ''}`} type="submit" disabled={busy || !no.trim() || (!admin && !password)}>绑定</button>
            </div>
          </form>
        )}
      </div>
      {unbinding && (
        <ConfirmSheet title="解除工资账户的绑定？" text="解除后工资暂不发放，直到绑定新的账户。" confirm="解除绑定"
          onClose={() => setUnbinding(false)} onConfirm={unbind} />
      )}
    </section>
  );
}

// 我的班次 on 我的 (design system SettingsPage), for accountants, storekeepers and presidents (tellers have 考勤): the week
// chosen, its 有效班次 and pay at the rates of one's identity now, and its shifts; or why there are none.
export function MyShifts({ userId, role }: { userId: string; role: PaidRole }) {
  const [monday, setMonday] = useState(weekOf(today())[0]);
  const payroll = usePayroll();
  const rates = useSalaryRates().data ?? undefined;
  const shifts = useShifts(monday, shiftDay(monday, 6), userId);
  const mine = payroll.data?.find((p) => p.user_id === userId);
  const rows = shifts.data ?? [];
  const r = rates?.[role];
  return (
    <section className="dc-stack" aria-label="我的班次">
      <p className="dc-list-title">我的班次</p>
      {payroll.data && !mine?.attendance ? (
        <Notice title="还没有参与考勤">先绑定工资账户，再请银行管理员开启。</Notice>
      ) : (
        <>
          <WeekBar monday={monday} onMonday={setMonday} />
          <Stats items={[
            ['有效', rows.filter((x) => x.status === 'confirmed').length, '个班次'],
            ['工资', rates ? formatAmount(earned(rows, rates)) : '—', 'HTB'],
          ]} />
          {shifts.error ? <Notice tone="danger" title="暂时无法读取考勤">请检查网络后刷新页面。</Notice>
            : shifts.isPending ? <ListLoading rows={3} label="正在加载考勤" /> : <WeekShifts monday={monday} rows={rows} />}
          <p className="dc-caption">工资：中午班每个 {r?.am ?? '—'} HTB，下午班每个 {r?.pm ?? '—'} HTB。</p>
        </>
      )}
    </section>
  );
}

// A duty's 轧账 status as on the 轧账 page; none for a duty begun before there was a 备用金.
const DUTY_TAGS: Record<string, ReactNode> = {
  open: <span className="dc-tag"><Icon name="clock" />上班中</span>,
  pending: <span className="dc-tag dc-tag-pending">待复核</span>,
  done: <span className="dc-tag dc-tag-success"><Icon name="success" />已轧账</span>,
  forced: <span className="dc-tag dc-tag-danger"><Icon name="warning" />强制下班</span>,
};

// "12 笔业务 · 补拿备用金 1 次 · 中午班": the transactions, the fetches when there were any, and the shifts of 上班 and 下班
// (with their days when the duty ran past midnight).
export function dutyLine(d: DutyEntry) {
  const days = new Set(d.shifts.map((s) => s.day)).size > 1;
  const shifts = [...d.shifts].sort((a, b) => (a.day + a.shift).localeCompare(b.day + b.shift)).map((s) => `${days ? `${md(s.day)} ` : ''}${SHIFTS[s.shift]}`);
  return [`${d.txns} 笔业务`, ...(d.float_adds ? [`补拿备用金 ${d.float_adds} 次`] : []), ...(shifts.length ? [shifts.join('、')] : [])].join(' · ');
}

// 上下班记录 on the teller's 考勤 (design system Attendance): every duty begun in the week shown, newest first, 20 at a
// time. An ended one prints its 下班总结 again; the open one cannot be tapped.
export function DutyRecords({ uid, teller, monday }: { uid: string; teller: string; monday: string }) {
  const history = useDutyHistory(uid, monday, shiftDay(monday, 6));
  const [printing, setPrinting] = useState<DutyEntry | null>(null);
  const rows = history.data?.pages.flat() ?? [];
  return (
    <section className="dc-card dc-stack" aria-label="上下班记录">
      <p className="dc-list-title">上下班记录</p>
      {history.isError && !history.data ? (
        <Notice tone="danger" title="暂时无法读取上下班记录"
          actions={<button className="dc-btn dc-btn-secondary dc-btn-sm" type="button" onClick={() => history.refetch()}>重试</button>} />
      ) : !history.data ? <ListLoading rows={3} label="正在加载上下班记录" /> : !rows.length ? (
        <p className="dc-caption">这一周没有上班记录。</p>
      ) : (
        <>
          <ul className="dc-list">
            {rows.map((d) => {
              const body = (
                <>
                  <span className="dc-list-icon"><Icon name="file-text" /></span>
                  <span>{dutySpan(d.started_at, d.ended_at)} {d.status && DUTY_TAGS[d.status]}<small className="dc-top-sub">{dutyLine(d)}</small></span>
                </>
              );
              return (
                <li key={d.id}>
                  {d.ended_at ? (
                    <button className="dc-list-link" type="button" aria-label={`打印 ${formatTime(d.started_at)} 的下班总结`} onClick={() => setPrinting(d)}>
                      {body}<Icon name="next" />
                    </button>
                  ) : <div className="dc-list-link">{body}</div>}
                </li>
              );
            })}
          </ul>
          {history.isFetchNextPageError ? (
            <div className="dc-load-more">
              <p className="dc-caption is-danger">暂时无法读取更早的记录</p>
              <button className="dc-btn dc-btn-secondary dc-btn-sm" type="button" onClick={() => history.fetchNextPage()}><Icon name="retry" />重试</button>
            </div>
          ) : history.hasNextPage && (
            <div className="dc-load-more">
              <button className={`dc-btn dc-btn-secondary dc-btn-sm ${history.isFetchingNextPage ? 'is-loading' : ''}`} type="button"
                disabled={history.isFetchingNextPage} onClick={() => history.fetchNextPage()}>加载更多</button>
            </div>
          )}
        </>
      )}
      {printing?.ended_at && (
        <PastSummarySheet duty={{ id: printing.id, started_at: printing.started_at, ended_at: printing.ended_at }} teller={teller} onClose={() => setPrinting(null)} />
      )}
    </section>
  );
}
