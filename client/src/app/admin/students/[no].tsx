import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Avatar, CloseSheet, ConfirmSheet, CreditPausedNotice, Desk, Icon, KvLoading, LegacyEntries, link, Notice, noticePages, PersonLoading, ResetNoticeSheet, SkeletonGroup, Summary, TxnList, TxnListLoading, useLegacy,
  type NoticeAccount,
} from '@/components';
import { classOf } from '@/lib/counter';
import { AppError, explain } from '@/lib/errors';
import { formatAmount, formatTime } from '@/lib/format';
import { useNewRows } from '@/lib/motion';
import { call } from '@/lib/rpc';
import { bankAdmin, managesLogins, useMe } from '@/lib/session';
import { pastGrades } from '@/lib/roster';
import { DIVISION, STATUS, usePromotion, useStudent, type AdminStudent } from '@/lib/students';
import { supabase } from '@/lib/supabase';
import { toTxn, type TxnRow } from '@/lib/txns';

type Status = Exclude<AdminStudent['status'], 'closed'>;
// The changes open from each status (set_student_status): a frozen account is unfrozen; a graduate can be restored,
// unless their cohort is past the division's grades: such a student only stays graduated (design system data.md「已毕业学生」).
const NEXT: Record<Status, Status[]> = { normal: ['frozen', 'graduated'], frozen: ['normal'], graduated: ['normal'] };
type Change = { label: (s: AdminStudent) => string; title: (s: AdminStudent) => string; text: (s: AdminStudent) => string; done: string };
const CHANGE: Record<Status, Change> = {
  frozen: {
    label: () => '冻结账户', title: (s) => `冻结${s.name}的账户？`, done: '账户已冻结',
    text: (s) => `冻结后柜台不能为${s.name}办理存款、取款和兑换，余额保留；之后可以随时解冻。`,
  },
  graduated: {
    label: () => '标记毕业', title: (s) => `把${s.name}标记为已毕业？`, done: '已标记毕业',
    text: (s) => `标记后柜台不能再为${s.name}办理业务，余额保留；标记错了可以恢复为在读。`,
  },
  normal: {
    label: (s) => (s.status === 'frozen' ? '解冻账户' : '恢复为在读'),
    title: (s) => (s.status === 'frozen' ? `解冻${s.name}的账户？` : `把${s.name}恢复为在读？`), done: '账户已恢复正常',
    text: (s) => `恢复后柜台可以继续为${s.name}办理业务。`,
  },
};

// One student: who they are, whether they have signed in, the latest movements with the way to all of them in 流水
// (teacher, president), 重置密码, freezing, unfreezing or marking them graduated (teacher; the counter then refuses
// them), and 注销 (teacher, sysadmin). A president reads it only. 旧台账明细 open from the 期初余额 among the latest
// movements, or from a notice above them when it is not among them.
export default function Student() {
  const { no } = useLocalSearchParams<{ no: string }>();
  const me = useMe().data!;
  const teacher = me.roles.includes('teacher');
  const money = bankAdmin(me);
  const manages = managesLogins(me);
  const queryClient = useQueryClient();
  const student = useStudent(no);
  const promotion = usePromotion();
  const txns = useQuery({
    queryKey: ['admin-student-txns', no],
    enabled: money,
    queryFn: async () => {
      const { data, error } = await supabase.from('txns').select('id,type,amount,balance_delta,payment,status,reason,created_at,entered_at,txn_items(name,qty)')
        .eq('student_no', no).order('created_at', { ascending: false }).order('seq', { ascending: false }).limit(10);
      if (error) throw error;
      return (data as TxnRow[]).map(toTxn);
    },
  });
  const fresh = useNewRows(txns.data?.map((t) => t.key));
  const legacy = useLegacy(no, money);
  const [confirm, setConfirm] = useState<'reset' | 'close' | Status | null>(null);
  const [result, setResult] = useState<{ tone: 'success' | 'danger'; title: string; text: string } | null>(null);
  const [notice, setNotice] = useState<{ account: NoticeAccount; at: Date } | null>(null);
  const s = student.data;
  const past = !!s && !!promotion.data && pastGrades(s.division, s.cohort, promotion.data);

  async function run(action: 'reset' | Status) {
    setConfirm(null);
    try {
      if (action === 'reset') {
        const r = await call<{ password: string }>('reset_password', { p_user_id: s!.user_id });
        setNotice({ account: { ...s!, password: r.password }, at: new Date() });
        setResult({ tone: 'success', title: '密码已重置', text: `新的初始密码在通知单上，请转交${s!.name}，下次登录时需要设置新密码。` });
      } else {
        await call('set_student_status', { p_student_no: s!.student_no, p_status: action });
        setResult({ tone: 'success', title: CHANGE[action].done, text: '' });
      }
      queryClient.invalidateQueries({ queryKey: ['admin-students'] });
    } catch (err) {
      setResult({ tone: 'danger', ...explain(err instanceof AppError ? err.code : '', err instanceof AppError ? err.detail : {}) });
    }
  }

  return (
    <Desk title="学生" back={() => router.navigate('/admin/students')}>
      <CreditPausedNotice />
      {student.isError && <Notice tone="danger" title="暂时无法读取学生信息">请检查网络后刷新页面。</Notice>}
      {student.isPending && <SkeletonGroup className="dc-stack"><PersonLoading side /><KvLoading rows={4} /></SkeletonGroup>}
      {student.data === null && <Notice tone="danger" title="未找到该学号">请返回学生列表重新查找。</Notice>}
      {s && (
        <div className="dc-split">
          <div className="dc-stack dc-enter">
            <div className="dc-person">
              <Avatar role="student" lg className="dc-person-avatar" />
              <div className="dc-person-main">
                <div className="dc-person-name">
                  {s.name}
                  {s.status !== 'normal' && <> <span className="dc-tag dc-tag-danger"><Icon name="warning" />{STATUS[s.status]}</span></>}
                </div>
                <div className="dc-person-meta"><span>{classOf(s)}</span>{s.class_label && <> · <span>{s.cohort} 届</span></>} · <span>学号 {s.student_no}</span></div>
              </div>
              {s.accounts && <div className="dc-person-side">{formatAmount(s.accounts.balance)}<small>当前余额 HTB</small></div>}
            </div>
            {result && <Notice tone={result.tone} title={result.title}>{result.text || undefined}</Notice>}
            <div className="dc-card">
              <Summary rows={[
                ['学部', DIVISION[s.division]],
                ['账户状态', STATUS[s.status]],
                ['登录', s.profiles?.disabled ? '已停用' : s.profiles?.must_change_password ? '还未设置新密码' : '已设置新密码'],
                ['开户时间', formatTime(s.opened_at)],
              ]} />
            </div>
            {past && s.status !== 'closed' && <p className="dc-caption">已超出本学部年级，只能保持毕业。</p>}
            {manages && s.status !== 'closed' && <button className="dc-btn dc-btn-secondary" type="button" onClick={() => { setResult(null); setConfirm('reset'); }}>重置密码</button>}
            {teacher && s.status !== 'closed' && NEXT[s.status].filter((to) => !past || to === 'graduated').map((to) => (
              <button key={to} className={`dc-btn dc-btn-ghost ${to === 'normal' ? '' : 'is-danger'}`} type="button"
                onClick={() => { setResult(null); setConfirm(to); }}>{CHANGE[to].label(s)}</button>
            ))}
            {manages && s.status !== 'closed' && (
              <button className="dc-btn dc-btn-ghost is-danger" type="button" onClick={() => { setResult(null); setConfirm('close'); }}>注销账号</button>
            )}
          </div>
          {money && (
            <section className="dc-stack dc-enter" style={{ '--i': 1 } as React.CSSProperties}>
              <div className="dc-section-head">
                <h2 className="heading">最近交易</h2>
                <a className="dc-btn dc-btn-ghost dc-btn-sm" {...link(`/admin/txns?student=${s.student_no}`)}>查看全部流水<Icon name="next" /></a>
              </div>
              {txns.data && !txns.data.some((t) => t.type === 'opening') && <LegacyEntries legacy={legacy} as="notice" />}
              {!txns.data ? <TxnListLoading /> : txns.data.length ? (
                <TxnList items={txns.data} fresh={fresh} below={(t) => t.type === 'opening' && <LegacyEntries legacy={legacy} as="button" />} />
              ) : <p className="dc-top-sub">还没有交易记录。</p>}
            </section>
          )}
        </div>
      )}
      {confirm === 'reset' && s && (
        <ConfirmSheet title={`重置 ${s.name} 的密码？`} confirm="重置密码" onClose={() => setConfirm(null)} onConfirm={() => run('reset')}
          text={<>将生成新的初始密码，随后打印或下载通知单转交本人；{s.name} 下次登录时需要设置新密码，已登录的设备会退出登录。</>} />
      )}
      {notice && <ResetNoticeSheet count={1} make={() => noticePages([notice.account], notice.at)} onClose={() => setNotice(null)} />}
      {confirm === 'close' && s && (
        <CloseSheet people={[{ id: s.user_id, name: s.name, no: s.student_no, balance: s.accounts?.balance }]} onClose={() => setConfirm(null)}
          onDone={(r) => {
            setConfirm(null);
            setResult(r);
            queryClient.invalidateQueries({ queryKey: ['admin-students'] });
          }} />
      )}
      {confirm && confirm !== 'reset' && confirm !== 'close' && s && (
        <ConfirmSheet title={CHANGE[confirm].title(s)} confirm={CHANGE[confirm].label(s)} onClose={() => setConfirm(null)}
          onConfirm={() => run(confirm)} text={CHANGE[confirm].text(s)} />
      )}
    </Desk>
  );
}
