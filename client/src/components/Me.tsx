import { useState } from 'react';
import { savedAccounts } from '@/lib/accounts';
import { useDuty } from '@/lib/duty';
import { formatAmount } from '@/lib/format';
import { classOf } from '@/lib/search';
import { PAID_ROLES, type PaidRole } from '@/lib/salary';
import { roleOf, ROLES, type Me, type Student } from '@/lib/session';
import { Avatar } from './Avatar';
import { MyShifts, PayAccount, SignIn } from './Attendance';
import { signed, useTerm } from './Account';
import { SaveLogin } from './Accounts';
import { ViewSwitch } from './Book';
import { DIVISIONS } from './Ranking';
import { OnDutySheet, SignOut } from './Sheet';
import { router } from 'expo-router';
import { Icon, link } from './ui';

const STATUS = { normal: '在读', frozen: '已冻结', graduated: '已毕业' } as const;

// 我的账户: the student's division, cohort, account status and this term's money in and out.
function StudentAccount({ s }: { s: Student }) {
  const term = useTerm(s.student_no).data;
  const value = (v: string | undefined) => v ?? <span className="dc-skeleton" style={{ display: 'inline-block', width: 48, height: 22 }} />;
  return (
    <div className="dc-stack is-sticky dc-enter" style={{ '--i': 1 } as React.CSSProperties}>
      <section className="dc-card">
        <h2 className="heading has-gap">我的账户</h2>
        <dl className="dc-kv">
          <div className="is-total"><dt>当前余额</dt><dd>{value(term && formatAmount(term.balance))}<small>HTB</small></dd></div>
          <div><dt>学部</dt><dd>{DIVISIONS[s.division]}</dd></div>
          <div><dt>学届</dt><dd>{s.cohort} 届</dd></div>
          <div><dt>账户状态</dt><dd>{value(term && STATUS[term.status])}</dd></div>
          <div><dt>本学期存入</dt><dd>{value(term && signed(term.saved))}</dd></div>
          <div><dt>本学期支出</dt><dd>{value(term && signed(term.spent))}</dd></div>
        </dl>
      </section>
    </div>
  );
}

// 我的 (every login): who is signed in, 切换账号 (this device's accounts), 在此设备保存登录 and 退出账号; a student also
// picks the 页面样式 (普通版 or 存折版) here, and sees 我的账户 beside the list; staff counted for pay (not the bank
// admin or the sysadmin) see their 工资账户, and those but tellers (who have 考勤) 签到 and 我的班次.
export function MeView({ me }: { me: Me }) {
  const s = me.student;
  const others = savedAccounts().filter((a) => a.id !== me.profile.id).length;
  const paid = s ? undefined : me.roles.find((r): r is PaidRole => (PAID_ROLES as string[]).includes(r));
  // A teller on duty is asked to go off duty before 切换账号 or 退出账号 (上班中退出).
  const duty = useDuty(me.profile.id, me.roles.includes('teller')).data;
  const onDuty = me.roles.includes('teller') ? duty : null;
  const [switching, setSwitching] = useState(false);
  const switchLink = link('/login?switch=1');
  const main = (
    <div className="dc-stack dc-enter">
      <div className="dc-person">
        <Avatar role={roleOf(me)} lg className="dc-person-avatar" />
        <div className="dc-person-main">
          <div className="dc-person-name">{me.profile.display_name}</div>
          <div className="dc-person-meta">
            {s ? <><span>{classOf(s)}</span> · <span>学号 {s.student_no}</span></>
              : <><span>{me.roles.map((r) => ROLES[r]).join('、') || '未分配身份'}</span> · <span>账号 {me.profile.login_id}</span></>}
          </div>
        </div>
      </div>
      {s && <ViewSwitch current="normal" />}
      {paid && <PayAccount userId={me.profile.id} />}
      {paid && paid !== 'teller' && <SignIn userId={me.profile.id} />}
      {paid && paid !== 'teller' && <MyShifts userId={me.profile.id} role={paid} />}
      <ul className="dc-list">
        <li>
          <a className="dc-list-link" {...switchLink} onClick={(e) => { if (onDuty) { e.preventDefault(); setSwitching(true); } else switchLink.onClick(e); }}>
            <span className="dc-list-icon"><Icon name="me" /></span>
            <span>切换账号<small className="dc-top-sub">{others ? `这台设备上还有 ${others} 个账号` : '登录其他账号'}</small></span>
            <Icon name="next" />
          </a>
        </li>
        <li><SaveLogin id={me.profile.id} /></li>
        <li>
          {switching && onDuty && (
            <OnDutySheet duty={onDuty} how="切换" onClose={() => setSwitching(false)} onGo={() => { setSwitching(false); router.push('/login?switch=1'); }} />
          )}
          <SignOut duty={onDuty} trigger={(open) => (
            <a className="dc-list-link is-danger" href="#" role="button" onClick={(e) => { e.preventDefault(); open(); }}>
              <span className="dc-list-icon"><Icon name="logout" /></span><span>退出账号</span><Icon name="next" />
            </a>
          )} />
        </li>
      </ul>
    </div>
  );
  return s ? <div className="dc-split">{main}<StudentAccount s={s} /></div> : main;
}
