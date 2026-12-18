import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { formatAmount, formatSigned, signClass } from '@/lib/format';
import { useRolling } from '@/lib/motion';
import { readAll, supabase } from '@/lib/supabase';
import { termStart } from '@/lib/term';
import { flows } from '@/lib/term-deposits';
import type { Txn } from '@/lib/txns';
import { SlowNotice, useSlow } from './Skeleton';
import { Icon } from './ui';

// +270, −45, and 0 with no sign when nothing came in or went out.
export const signed = (n: number) => (n ? formatSigned(n) : '0');

// BalanceCard: the largest number on the page, on a dolphin-blue card with the wave at its foot; with this term's
// money, the pills say what came in and went out.
export function BalanceCard({ amount, term }: { amount: number; term?: { saved: number; spent: number } }) {
  const shown = useRolling(amount);
  return (
    <div className="dc-balance">
      <div className="dc-balance-label"><Icon name="coin" />我的海豚币</div>
      <div className="dc-balance-amount">{formatAmount(shown)}<span>HTB</span></div>
      {term && <div className="dc-balance-split"><span>本学期存入 <b>{signed(term.saved)}</b></span><span>本学期支出 <b>{signed(term.spent)}</b></span></div>}
      <div className="dc-waves" aria-hidden="true"><i /><i /><i /></div>
    </div>
  );
}

// A student's balance, 定期合计, account status and this term's businesses, with what came in and went out (not the
// 定期 transfers nor 贷款, flows).
export function useTerm(studentNo: string) {
  const term = termStart();
  return useQuery({
    queryKey: ['student-term', studentNo, term],
    queryFn: async () => {
      const [account, rows] = await Promise.all([
        supabase.from('accounts').select('balance,term_total,students(status)').eq('student_no', studentNo).single(),
        readAll<{ balance_delta: number; term_id: string | null; loan_id: string | null; wealth_id: string | null }>((from, to) => supabase.from('txns').select('balance_delta,term_id,loan_id,wealth_id')
          .eq('student_no', studentNo).gte('created_at', `${term}T00:00:00+08:00`).order('seq').range(from, to)),
      ]);
      if (account.error) throw account.error;
      const status = (account.data.students as unknown as { status: 'normal' | 'frozen' | 'graduated' }).status;
      const { saved, spent } = flows(rows);
      return { balance: account.data.balance, term_total: account.data.term_total, status, saved, spent };
    },
  });
}

// TxnList: icon, "业务 · 详情", time, and the signed amount with a word (存入 / 取出 / 余额支付), never colour alone; a cash
// business shows its amount unsigned, as it leaves the balance as it is. `below` adds a row's control under its time
// (旧台账明细 under the 期初余额).
export function TxnList({ items, fresh, below }: { items: Txn[]; fresh: ReadonlySet<string>; below?: (t: Txn) => ReactNode }) {
  return (
    <ul className="dc-txns dc-stagger">
      {items.map((t) => (
        <li key={t.key} className={`dc-txn ${t.kind} ${fresh.has(t.key) ? 'is-new' : ''}`}>
          <span className="dc-txn-icon"><Icon name={t.icon} /></span>
          <div className="dc-txn-main">
            <div className="dc-txn-title">{t.title}</div>
            <div className="dc-txn-time">{t.time}{t.entered && ` · ${t.entered}`}</div>
            {below?.(t)}
          </div>
          <div className={`dc-txn-amount ${signClass(t.amount)}`}>{t.amount ? formatSigned(t.amount) : formatAmount(t.paid)}<small>{t.note}</small></div>
        </li>
      ))}
    </ul>
  );
}

// Skeleton rows while the list loads.
export function TxnListLoading({ rows = 3, label = '正在加载交易' }: { rows?: number; label?: string }) {
  if (useSlow()) return <SlowNotice />;
  return (
    <ul className="dc-txns" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="dc-txn" aria-hidden="true">
          <span className="dc-skeleton" style={{ width: 52, height: 52, borderRadius: 'var(--radius-md)' }} />
          <div className="dc-txn-main">
            <span className="dc-skeleton" style={{ width: '60%', height: 18 }} />
            <span className="dc-skeleton" style={{ width: '36%', height: 14, marginTop: 8 }} />
          </div>
          <span className="dc-skeleton" style={{ width: 48, height: 22 }} />
        </li>
      ))}
    </ul>
  );
}
