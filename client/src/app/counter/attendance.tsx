import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { CounterPage, DutyCard, DutyRecords, ListLoading, Notice, SalaryAccount, Stats, today, WeekBar, WeekShifts } from '@/components';
import { usePayroll, useSalaryRates, useShifts, weekOf } from '@/lib/attendance';
import { formatAmount, shiftDay } from '@/lib/format';
import { earned } from '@/lib/salary';
import { useMe } from '@/lib/session';

// 考勤 (PHASE-1.md §7.5): 上班 and 下班, a week of shifts (any week by its arrows or a day from the calendar), the
// week's 有效班次 and pay, its 上下班记录, and the student account the pay goes to. `?count=1` (去下班 from 上班中退出)
// opens 点储蓄盒 at once.
export default function Attendance() {
  const me = useMe().data!;
  const { count } = useLocalSearchParams<{ count?: string }>();
  const [monday, setMonday] = useState(weekOf(today())[0]);
  const sunday = shiftDay(monday, 6);
  const payroll = usePayroll();
  const rates = useSalaryRates().data ?? undefined;
  const mine = payroll.data?.find((p) => p.user_id === me.profile.id);
  const shifts = useShifts(monday, sunday, me.profile.id);
  const rows = shifts.data ?? [];
  const r = rates?.teller;
  return (
    <CounterPage title="考勤">
      <div className="dc-split">
        <div className="dc-stack dc-enter">
          <DutyCard me={me} count={count === '1'} />
          {payroll.data && !mine?.attendance && (
            <Notice title="还没有参与考勤">先绑定工资账户，再请银行管理员开启。</Notice>
          )}
          <WeekBar monday={monday} onMonday={setMonday} />
          <Stats items={[
            ['有效', rows.filter((x) => x.status === 'confirmed').length, '个班次'],
            ['待审', rows.filter((x) => x.status === 'pending').length, '个班次'],
            ['工资', rates ? formatAmount(earned(rows, rates)) : '—', 'HTB'],
            ['已发', formatAmount(rows.reduce((s, x) => s + (x.pay ?? 0), 0)), 'HTB'],
          ]} />
          {shifts.error ? <Notice tone="danger" title="暂时无法读取考勤">请检查网络后刷新页面。</Notice>
            : shifts.isPending ? <ListLoading rows={3} label="正在加载考勤" /> : <WeekShifts monday={monday} rows={rows} />}
          <p className="dc-top-sub">工资：中午班每个 {r?.am ?? '—'} HTB，下午班每个 {r?.pm ?? '—'} HTB。</p>
        </div>
        <div className="dc-stack dc-enter" style={{ '--i': 1 } as React.CSSProperties}>
          <DutyRecords uid={me.profile.id} teller={me.profile.display_name} monday={monday} />
          <SalaryAccount userId={me.profile.id} payroll={mine} />
        </div>
      </div>
    </CounterPage>
  );
}
