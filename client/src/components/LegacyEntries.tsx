import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { legacyText, legacyTxn, type LegacyEntry } from '@/lib/legacy';
import { call } from '@/lib/rpc';
import { TxnList } from './Account';
import { ConfirmSheet } from './Sheet';
import { Notice } from './ui';

export type Legacy = UseQueryResult<LegacyEntry[]>;
const NONE: ReadonlySet<string> = new Set();

// A student's 旧台账明细 (legacy_entries_of), read where its way in is shown; `enabled` false for whoever may not read them.
export function useLegacy(studentNo: string, enabled = true): Legacy {
  return useQuery({
    queryKey: ['legacy-entries', studentNo],
    enabled,
    queryFn: () => call<LegacyEntry[]>('legacy_entries_of', { p_student_no: studentNo }),
  });
}

// The sheet (design system data.md「旧台账明细」): what the lines add up to, then every line in the ledger's order, with
// no balance after each; only 关闭. It reads them again on opening; when that fails, a danger notice with 重试.
function LegacySheet({ legacy, onClose }: { legacy: Legacy; onClose: () => void }) {
  const { refetch } = legacy;
  useEffect(() => { refetch(); }, [refetch]);
  const entries = legacy.data ?? [];
  return (
    <ConfirmSheet title="旧台账明细" text={legacyText(entries)} confirm="关闭" cancel={null} onConfirm={onClose} onClose={onClose}>
      <div className="dc-sheet-body">
        {legacy.isError ? (
          <Notice tone="danger" title="暂时无法读取旧台账明细"
            actions={<button className={`dc-btn dc-btn-secondary dc-btn-sm ${legacy.isFetching ? 'is-loading' : ''}`} type="button"
              disabled={legacy.isFetching} onClick={() => refetch()}>重试</button>}>请检查网络后重试。</Notice>
        ) : <TxnList items={entries.map((e) => legacyTxn(e))} fresh={NONE} />}
      </div>
    </ConfirmSheet>
  );
}

// The way in, shown only once the lines are read and there are some (nothing when they cannot be read, so the ledger
// shows as it is): `button` under the 期初余额's time, `notice` above a ledger without one ("查看"), `link` in a
// 存折 page's heading.
export function LegacyEntries({ legacy, as }: { legacy: Legacy; as: 'button' | 'notice' | 'link' }) {
  const [open, setOpen] = useState(false);
  // Safari does not focus what is clicked: focus it first, so the sheet gives focus back to it.
  const show = (e: React.MouseEvent<HTMLElement>) => { e.preventDefault(); e.currentTarget.focus(); setOpen(true); };
  const n = legacy.data?.length;
  if (!n) return null;
  const label = `旧台账明细 ${n} 笔`;
  return (
    <>
      {as === 'button' && <button className="dc-btn dc-btn-ghost dc-btn-sm" type="button" onClick={show}>{label}</button>}
      {as === 'link' && <a href="#" role="button" onClick={show}>{label}</a>}
      {as === 'notice' && (
        <Notice title={label} icon="passbook"
          actions={<button className="dc-btn dc-btn-secondary dc-btn-sm" type="button" onClick={show}>查看</button>}>
          迁入前纸质台账的记录，不计入余额。
        </Notice>
      )}
      {open && <LegacySheet legacy={legacy} onClose={() => setOpen(false)} />}
    </>
  );
}
