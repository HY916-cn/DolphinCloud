import { createClient } from '@supabase/supabase-js';

declare global {
  // Written by the container at start-up (docker/bin/dolphin-entrypoint) and loaded by public/index.html.
  interface Window { __DOLPHIN_CONFIG__?: { supabaseUrl: string; anonKey: string } }
}

// 在此设备保存登录 (lib/accounts.ts): a saved account's session is kept in localStorage, across restarts; any other
// only in this tab's sessionStorage, so closing the tab, the browser or the home-screen app signs it out.
function savedHere(session: string) {
  try {
    const id = (JSON.parse(session) as { user?: { id?: string } }).user?.id;
    // Read here rather than through lib/accounts.ts, which imports this file. Accounts from before the choice are saved.
    const list = JSON.parse(localStorage.getItem('dolphin.accounts') ?? '[]') as { id: string; saved?: boolean }[];
    return list.some((a) => a.id === id && (a.saved ?? true));
  } catch {
    return false;
  }
}
// Each tab keeps the account it is using (design system LoginPage「多个标签页」): `dolphin.tab` in sessionStorage is this
// tab's account ('' after it signs out), and each account's session is kept under `dolphin.session:<id>`, so tabs using
// the same account share its refreshed tokens and signing in or switching in one tab leaves the others as they are. A
// new tab starts with the account signed in last (`dolphin.last`), if its session is kept on this device.
const TAB = 'dolphin.tab';
const LAST = 'dolphin.last';
const slot = (id: string) => `dolphin.session:${id}`;
// supabase-js's default key, where sessions were stored before; moved to its account's slot at start (keepSession).
const legacyKey = `sb-${window.location.hostname.split('.')[0]}-auth-token`;
// A key of this page alone: supabase-js tells other tabs with the same key about each sign-in and sign-out, which
// would put another tab's account into this one.
const storageKey = `dolphin-auth-${Math.random().toString(36).slice(2)}`;
const userOf = (session: string) => {
  try {
    return (JSON.parse(session) as { user?: { id?: string } }).user?.id ?? null;
  } catch {
    return null;
  }
};
// The account this tab uses: null before it has one, '' after it signed out.
export function tabAccount() {
  try {
    return sessionStorage.getItem(TAB);
  } catch {
    return null;
  }
}
const storage = {
  getItem: (key: string) => {
    if (key !== storageKey) return sessionStorage.getItem(key);
    const mine = tabAccount();
    const id = mine ?? localStorage.getItem(LAST);
    if (!id) return null;
    const value = sessionStorage.getItem(slot(id)) ?? localStorage.getItem(slot(id));
    if (value && mine === null) sessionStorage.setItem(TAB, id);
    return value;
  },
  setItem: (key: string, value: string) => {
    if (key !== storageKey) return sessionStorage.setItem(key, value);
    const id = userOf(value);
    if (!id) return;
    // A sign-in or a switch to another account; refreshing this one's tokens is neither.
    if (tabAccount() !== id) {
      sessionStorage.setItem(TAB, id);
      localStorage.setItem(LAST, id);
    }
    const [keep, drop] = savedHere(value) ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
    keep.setItem(slot(id), value);
    drop.removeItem(slot(id));
  },
  removeItem: (key: string) => {
    if (key !== storageKey) return sessionStorage.removeItem(key);
    const id = tabAccount();
    sessionStorage.setItem(TAB, '');
    if (!id) return;
    localStorage.removeItem(slot(id));
    sessionStorage.removeItem(slot(id));
    if (localStorage.getItem(LAST) === id) localStorage.removeItem(LAST);
  },
};

// The API is served from the same origin as the app, so the client always talks to location.origin.
export const supabase = createClient(window.location.origin, window.__DOLPHIN_CONFIG__?.anonKey ?? '', {
  global: { headers: { 'X-Device-Id': deviceId() } },
  auth: { storage, storageKey },
});

// Moves the active session to where 在此设备保存登录 now says; also run once at start for a session stored before
// under supabase-js's own key.
export function keepSession() {
  try {
    const legacy = sessionStorage.getItem(legacyKey) ?? localStorage.getItem(legacyKey);
    if (legacy) {
      sessionStorage.removeItem(legacyKey);
      localStorage.removeItem(legacyKey);
      if (tabAccount() === null) storage.setItem(storageKey, legacy);
    }
    const value = storage.getItem(storageKey);
    if (value) storage.setItem(storageKey, value);
  } catch {
    // Private mode: nothing is kept.
  }
}
keepSession();

// This tab's account was signed out in another tab: its session here is ended too, without telling the other tabs.
export async function leaveTab() {
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  try {
    storage.removeItem(storageKey);
  } catch {
    // Private mode: nothing was kept.
  }
}

// A stable id per browser, recorded on every transaction and audit entry.
function deviceId() {
  try {
    let id = localStorage.getItem('dolphin.device');
    if (!id) localStorage.setItem('dolphin.device', (id = crypto.randomUUID()));
    return id;
  } catch {
    return 'unknown';
  }
}

export type LoginKind = 'student' | 'staff';
export const loginEmail = (kind: LoginKind, loginId: string) => `${loginId.trim().toLowerCase()}@${kind}.dolphin.internal`;

// The sign-in hook cannot see this device: note_login adds its device id, IP and browser to the login.ok just recorded.
// Called after each sign-in with a password (the login page and the 存折 cover); switching accounts or refreshing the
// token does not sign in again. Not waited for, and a failure leaves the sign-in as it is.
export function noteLogin() {
  supabase.rpc('note_login').then(() => {}, () => {});
}

// The API returns at most 1000 rows a request (PGRST_DB_MAX_ROWS); a school has up to 2000 students, so whole-roster
// reads go page by page. `page` must order by a unique key so the pages do not overlap.
const PAGE = 1000;
export async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
  }
}
