import { router, Slot, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { BookCover, BookShell, Gate } from '@/components';
import { studentView, useMe, useSession } from '@/lib/session';

// 存折版 (students only): the closed cover until a student opens it with 账号 and 密码, then the open 存折. Another
// login signed in here goes to its own pages. /book?login=1 (打开存折版 on the login page) is the empty cover even while
// an account is signed in: the 存折 opened there is the account signed in on it.
export default function BookLayout() {
  const { session, ready } = useSession();
  const me = useMe();
  const params = useLocalSearchParams<{ login?: string }>();
  const [asked, setAsked] = useState(params.login === '1');
  useEffect(() => {
    studentView('book');
    // Every part's page is loaded while the 存折 is closed, so it never opens or turns to an empty book.
    Promise.all([import('./index'), import('./txns'), import('./ranking'), import('./me')]).catch(() => {});
  }, []);
  if (asked) return <BookCover onOpen={() => { setAsked(false); router.replace('/book'); }} />;
  if (!ready || !session || me.isPending) return <BookCover opening={!ready || !!session} />;
  return <Gate allow={(m) => !!m.student}>{() => <BookShell><Slot /></BookShell>}</Gate>;
}
