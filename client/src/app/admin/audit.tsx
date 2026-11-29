import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Desk, FilterBar, filtered, Icon, link, NO_FILTER, Notice, sectionsFor, TxnListLoading, type Chip, type Filter, type Suggestion } from '@/components';
import { actionName, allActions, changes, KINDS, GROUPS, peopleOf, profileOf, subject, type Entry, type Names } from '@/lib/audit';
import { formatTime } from '@/lib/format';
import { findScopes } from '@/lib/search';
import { useNewRows } from '@/lib/motion';
import { useMe } from '@/lib/session';
import { useStudents } from '@/lib/students';
import { supabase } from '@/lib/supabase';

const PAGE = 50;
// Names of the actors and of the people entries are about; `staff` holds the staff logins among them.
type People = { names: Names; staff: Set<string> };
// What the search picked: whose entries (an actor, or a student: their own and about them) and which action.
type AuditFilter = Filter & { actor: string; student: { no: string; id: string | null; name: string } | null; action: string };
const asRow = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

// The page of the entry's object, when there is one: the staff login, the student, the product, or for a reversal
// the student's 流水.
type Target = { href: string; label: string } | null;
function targetOf(e: Entry, staff: Set<string>): Target {
  const id = profileOf(e);
  if (id) return staff.has(id) ? { href: `/admin/staff/${id}`, label: '查看账号' } : null;
  if (e.target?.startsWith('students:')) return { href: `/admin/students/${e.target.slice(9)}`, label: '查看学生' };
  if (e.target?.startsWith('products:')) return { href: `/admin/products/${e.target.slice(9)}`, label: '查看商品' };
  if (e.target?.startsWith('risk_alerts:')) return { href: `/admin/alerts/${e.target.slice(12)}`, label: '查看提醒' };
  if (e.target?.startsWith('loans:')) return { href: `/admin/loans/${e.target.slice(6)}`, label: '查看贷款' };
  const no = e.action === 'txn.reverse' || e.action === 'txn.correct' ? asRow(e.before).student_no : e.action === 'txn.manual' ? asRow(e.after).student_no : null;
  return no ? { href: `/admin/txns?student=${no}`, label: '查看学生流水' } : null;
}

// 日志 (teacher, sysadmin): the audit log, newest first, 50 at a time; a row opens to show what changed and links to
// its object. The filter bar finds a login (staff, or a student: their own entries and those about them) or an
// action, then the days and the types. ?actor=<profile id> starts with one login's entries.
export default function Audit() {
  const { actor } = useLocalSearchParams<{ actor?: string }>();
  return <AuditLog key={actor ?? ''} actor={actor ?? ''} />;
}

function AuditLog({ actor: initial }: { actor: string }) {
  const me = useMe().data!;
  const students = useStudents();
  const [f, setF] = useState<AuditFilter>({ ...NO_FILTER, actor: initial, student: null, action: '' });
  const set = (patch: Partial<AuditFilter>) => setF((x) => ({ ...x, ...patch }));
  // Only links to pages this login may open.
  const allowed = (href: string) => sectionsFor(me).some((s) => href.startsWith(s.href));
  // Staff logins for the search, stopped and closed ones too: the log is their record.
  const staff = useQuery({
    queryKey: ['audit-staff'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id,display_name').eq('login_kind', 'staff').order('display_name');
      if (error) throw error;
      return data as { id: string; display_name: string }[];
    },
  });
  const actorName = f.actor ? staff.data?.find((p) => p.id === f.actor)?.display_name ?? '…' : '';

  function suggest(text: string): Suggestion[] {
    const q = text.toLowerCase();
    const actions = allActions();
    return [
      ...(staff.data ?? []).filter((p) => p.display_name.toLowerCase().includes(q)).slice(0, 4)
        .map((p) => ({ key: `p-${p.id}`, icon: 'teacher' as const, label: p.display_name, note: '工作人员', pick: () => set({ actor: p.id, student: null }) })),
      ...findScopes(students.data?.index ?? [], text, 6).filter((s) => s.kind === 'student').map((s) => {
        const row = s.kind === 'student' ? students.data?.rows.find((r) => r.student_no === s.student_no) : undefined;
        return { key: `s-${s.label}`, icon: 'me' as const, label: s.label, note: s.note,
          pick: () => set({ actor: '', student: { no: row?.student_no ?? '', id: row?.user_id ?? null, name: row?.name ?? s.label } }) };
      }),
      ...actions.filter(([, n]) => n.includes(text)).slice(0, 4)
        .map(([a, n]) => ({ key: `a-${a}`, icon: 'inbox' as const, label: `操作：${n}`, pick: () => set({ action: a }) })),
    ];
  }
  const chips: Chip[] = [
    ...(f.actor ? [{ key: 'actor', label: `操作人 ${actorName}`, clear: () => set({ actor: '' }) }] : []),
    ...(f.student ? [{ key: 'student', label: `${f.student.name} · 学号 ${f.student.no}`, clear: () => set({ student: null }) }] : []),
    ...(f.action ? [{ key: 'action', label: `操作 ${actionName(f.action)}`, clear: () => set({ action: '' }) }] : []),
  ];
  const narrowed = chips.length > 0 || filtered(f);

  const list = useInfiniteQuery({
    queryKey: ['audit-log', f],
    initialPageParam: 0,
    getNextPageParam: (last: { entries: Entry[] } & People, pages) => (last.entries.length === PAGE ? pages.length : undefined),
    queryFn: async ({ pageParam }) => {
      let q = supabase.from('audit_log').select('id,at,actor_id,action,target,before,after,ip,device_id');
      if (f.actor) q = q.eq('actor_id', f.actor);
      if (f.student) q = q.or([`target.eq."students:${f.student.no}"`, ...(f.student.id ? [`actor_id.eq.${f.student.id}`, `target.eq."profiles:${f.student.id}"`] : [])].join(','));
      if (f.action) q = q.eq('action', f.action);
      if (f.kinds.length) q = q.or(f.kinds.flatMap((k) => GROUPS[k][1]).map((p) => `action.like."${p}*"`).join(','));
      if (f.from) q = q.gte('at', `${f.from}T00:00:00+08:00`);
      if (f.to) q = q.lt('at', `${f.to}T24:00:00+08:00`);
      const { data, error } = await q.order('id', { ascending: false }).range(pageParam * PAGE, pageParam * PAGE + PAGE - 1);
      if (error) throw error;
      const entries = data as Entry[];
      const ids = [...new Set(entries.flatMap((e) => [e.actor_id, profileOf(e), ...peopleOf(e)].filter((id): id is string => !!id)))];
      const names: Names = new Map();
      const staff = new Set<string>();
      if (ids.length) {
        const { data: people, error: e } = await supabase.from('profiles').select('id,display_name,login_kind').in('id', ids);
        if (e) throw e;
        for (const p of people) {
          names.set(p.id, p.display_name);
          if (p.login_kind === 'staff') staff.add(p.id);
        }
      }
      return { entries, names, staff };
    },
  });
  const pages = list.data?.pages;
  const fresh = useNewRows(pages?.flatMap((p) => p.entries.map((e) => e.id)), JSON.stringify(f));

  return (
    <Desk title="日志">
      <FilterBar label="筛选日志" placeholder="搜索操作人、学生或操作" value={f} onChange={(v) => setF((x) => ({ ...x, ...v }))}
        kinds={KINDS} suggest={suggest} chips={chips} times={false} />
      <section className="dc-stack dc-enter" aria-label="操作日志">
        {list.error && !pages ? (
          <Notice tone="danger" title="暂时无法读取日志">请检查网络后刷新页面。</Notice>
        ) : !pages ? (
          <TxnListLoading />
        ) : pages[0].entries.length ? (
          <>
            <ul className="dc-txns">
              {pages.flatMap((p) => p.entries.map((e) => ({ e, p }))).map(({ e, p }, i) => {
                const to = targetOf(e, p.staff);
                return <AuditLine key={e.id} first={!i} isNew={fresh.has(String(e.id))} entry={e} names={p.names} to={to && allowed(to.href) ? to : null} />;
              })}
            </ul>
            {list.isFetchingNextPage && <TxnListLoading rows={2} />}
          </>
        ) : (
          <div className="dc-card">
            <div className="dc-empty">
              <span className="dc-empty-icon"><Icon name="inbox" /></span>
              <h3>{narrowed ? '没有符合条件的日志' : '还没有操作日志'}</h3>
              <p>{narrowed ? '换个搜索、日期或类型试试。' : '导入名册、修改参数等操作会记录在这里。'}</p>
            </div>
          </div>
        )}
        {list.error && pages && <Notice tone="danger" title="暂时无法读取更早的日志">请检查网络后再试一次。</Notice>}
        {list.hasNextPage && !list.isFetchingNextPage && (
          <button className="dc-btn dc-btn-secondary dc-btn-block" type="button" onClick={() => list.fetchNextPage()}>加载更多</button>
        )}
      </section>
    </Desk>
  );
}

function AuditLine({ entry, names, first, isNew, to }: { entry: Entry; names: Names; first: boolean; isNew: boolean; to: Target }) {
  const actor = entry.actor_id ? names.get(entry.actor_id) ?? '已删除的账号' : '系统';
  const what = subject(entry, names);
  const diff = changes(entry, names);
  const open = diff.length > 0 || !!to;
  const where = [entry.device_id && `设备 ${entry.device_id.slice(0, 8)}`, entry.ip && `IP ${entry.ip}`].filter(Boolean).join(' · ');
  return (
    <li style={first ? undefined : { borderTop: '2px dashed var(--line)' }}>
      <details>
        <summary className={`dc-txn ${isNew ? 'is-new' : ''}`}>
          <span className="dc-txn-icon"><Icon name={entry.action.startsWith('check.') ? 'warning' : 'bell'} /></span>
          <div className="dc-txn-main">
            <div className="dc-txn-title">{actionName(entry.action)}{what && ` · ${what}`}</div>
            <div className="dc-txn-time">{actor} · {formatTime(entry.at)}</div>
            {where && <div className="dc-txn-time">{where}</div>}
          </div>
          {open && <span style={{ width: 24, flex: 'none' }}><Icon name="expand" /></span>}
        </summary>
        {open && (
          <div className="dc-stack dc-expand-body">
            {diff.length > 0 && (
              <dl className="dc-kv">
                {diff.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            )}
            {to && <div><a className="dc-btn dc-btn-ghost dc-btn-sm" {...link(to.href)}>{to.label}<Icon name="next" /></a></div>}
          </div>
        )}
      </details>
    </li>
  );
}
