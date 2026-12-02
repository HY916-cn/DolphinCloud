import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { readKept, rememberSession, renameAccount, savedAccounts, writeKept } from './accounts';
import { leaveTab, supabase, tabAccount, type LoginKind } from './supabase';

export type Role = 'teller' | 'accountant' | 'storekeeper' | 'president' | 'teacher' | 'sysadmin';
export const ROLES: Record<Role, string> = {
  teller: '柜员', accountant: '财务', storekeeper: '库管', president: '行长', teacher: '银行管理员', sysadmin: '运维员',
};
// The identity an account shows: a student login, one of the staff roles, or null for a login with none yet.
export type AccountRole = Role | 'student' | null;
export type Profile = { id: string; login_kind: LoginKind; login_id: string; display_name: string; must_change_password: boolean; disabled: boolean };
export type Student = { student_no: string; name: string; division: 'primary' | 'junior'; cohort: number; class_no: number; class_label: string | null };
export type Me = { profile: Profile; roles: Role[]; student: Student | null };

type SessionState = { session: Session | null; ready: boolean; signedOutElsewhere?: boolean };
const SessionContext = createContext<SessionState & { seen: () => void }>({ session: null, ready: false, seen: () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ session: null, ready: false });
  const queryClient = useQueryClient();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, ready: true }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Every new or refreshed session is copied to this device's account list (lib/accounts.ts).
      if (session) rememberSession(session);
      setState((s) => ({ ...s, session, ready: true }));
      queryClient.invalidateQueries({ queryKey: ['me'] });
    });
    // Another tab signed out (or forgot) the account this tab uses: this tab leaves it too and goes back to 切换账号,
    // saying why (design system LoginPage「多个标签页」).
    const changed = (e: StorageEvent) => {
      if (e.key !== 'dolphin.accounts' && e.key !== null) return;
      const id = tabAccount();
      if (!id || savedAccounts().some((a) => a.id === id)) return;
      leaveTab().then(() => setState({ session: null, ready: true, signedOutElsewhere: true }));
    };
    addEventListener('storage', changed);
    return () => {
      data.subscription.unsubscribe();
      removeEventListener('storage', changed);
    };
  }, [queryClient]);
  const seen = useCallback(() => setState((s) => ({ ...s, signedOutElsewhere: false })), []);
  const value = useMemo(() => ({ ...state, seen }), [state, seen]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);

// The last copy read is kept on the device, so a page reloaded without a network still knows who is signed in
// (the offline counter, PHASE-1.md §7.7). A fresh copy replaces it as soon as the server answers.
const meKey = (uid: string) => `dolphin.me:${uid}`;
function savedMe(uid: string | undefined): Me | undefined {
  try {
    return uid ? JSON.parse(readKept(meKey(uid)) ?? 'null') ?? undefined : undefined;
  } catch {
    return undefined;
  }
}

export const roleOf = (me: Me): AccountRole => (me.student ? 'student' : me.roles[0] ?? null);
// The identity of an account signed in on this device, from what was kept of it; undefined when nothing was kept.
export function savedRole(uid: string): AccountRole | undefined {
  const me = savedMe(uid);
  return me && roleOf(me);
}

// Who is signed in: profile, roles and (for a student login) the student record.
export function useMe() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: ['me', uid],
    enabled: !!uid,
    initialData: () => savedMe(uid),
    initialDataUpdatedAt: 0,
    queryFn: async (): Promise<Me> => {
      const [profile, roles, student] = await Promise.all([
        supabase.from('profiles').select('id,login_kind,login_id,display_name,must_change_password,disabled').eq('id', uid!).single(),
        supabase.from('user_roles').select('role').eq('user_id', uid!),
        supabase.from('students').select('student_no,name,division,cohort,class_no,class_label').eq('user_id', uid!).maybeSingle(),
      ]);
      if (profile.error) throw profile.error;
      if (roles.error) throw roles.error;
      if (student.error) throw student.error;
      renameAccount(uid!, profile.data.display_name);
      const me: Me = {
        profile: profile.data,
        roles: roles.data.map((r) => r.role as Role),
        student: (student.data as Student | null) ?? null,
      };
      writeKept(uid!, meKey(uid!), JSON.stringify(me));
      return me;
    },
  });
}

// 行长 has the bank admin's rights in everything but managing logins (PHASE-1.md §4.1).
export const bankAdmin = (me: Me) => me.roles.includes('teacher') || me.roles.includes('president');
export const managesLogins = (me: Me) => !me.roles.includes('president');

// Which of the two student versions this device opens: the 存折版 (/book) once a student has used it here, until the
// 普通版 (/student) is used again. Each version's layout records itself.
const VIEW = 'dolphin.student-view';
export function studentView(set?: 'book' | 'normal') {
  try {
    if (set) localStorage.setItem(VIEW, set);
    return localStorage.getItem(VIEW);
  } catch {
    return null;
  }
}

// Where a login works: each account has one identity (PHASE-1.md §4.1).
export function home(me: Me) {
  if (me.student) return studentView() === 'book' ? '/book' as const : '/student' as const;
  if (me.roles.includes('teller')) return '/counter' as const;
  if (me.roles.length) return '/admin' as const;
  return null;
}
