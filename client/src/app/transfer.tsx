import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import { Icon, Notice, Toast } from '@/components';
import { AppError, explain } from '@/lib/errors';
import { fileIcon } from '@/lib/files';
import { formatTime } from '@/lib/format';
import { codeDigits, contentsTotal, formatSize, MAX_FILE, MAX_FILES, MAX_TEXT, MAX_TOTAL, remaining, sendProgress, stallWatch, textChars, tooLarge } from '@/lib/public';
import { call } from '@/lib/rpc';

type Status = 'ready' | 'waiting' | 'uploading' | 'done' | 'failed';
type Item = { key: number; file: File; status: Status; progress: number };
type Problem = { title: string; text: string };
type Pickup = { id: string; code: string; expires_at: string; files: { seq: number; name: string; size: number; url?: string }[]; text: string | null };

const failure = (e: unknown, side: 'send' | 'receive') =>
  explain(e instanceof AppError ? e.code : '', { ...(e instanceof AppError ? e.detail : {}), transfer: side });
const due = (iso: string) => `${formatTime(iso)} 到期`;
// Now, again every minute: 剩余时间 is worked out when the page opens and each minute after.
function useMinute() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
const MB = 1_048_576;
const chars = (n: number) => n.toLocaleString('en-US');

// 步骤条: where the send or the take has got to; the steps before are done, the ones after still to come.
function Steps({ names, at }: { names: string[]; at: number }) {
  return (
    <ol className="dc-steps" aria-label="步骤">
      {names.map((n, i) => <li key={n} className={i < at ? 'is-done' : undefined} aria-current={i === at ? 'step' : undefined}>{n}</li>)}
    </ol>
  );
}

// 使用说明 at the bottom of the right column, one for each tab.
const GUIDE = {
  send: {
    rows: [['保留时间', '7 天，到期自动删除'], ['文件个数', '一次至多 20 个'], ['单个文件', '100 MB 以内'], ['合计大小', '200 MB 以内'], ['文字', '一次至多 10,000 字'], ['上传次数', '同一网络每小时 10 次']],
    note: '不用登录，拿到取件码的人都能看到文件和文字。请不要发送含个人信息的内容。',
  },
  receive: {
    rows: [['有效期', '生成后 7 天'], ['下载次数', '有效期内不限'], ['输错取件码', '连错 10 次后等 10 分钟']],
    note: '文件按原文件名保存到这台设备，不在页面里打开；文字照原样显示，可以复制。',
  },
};
function Guide({ tab }: { tab: keyof typeof GUIDE }) {
  return (
    <section className="dc-card dc-stack" aria-labelledby={`guide-${tab}`}>
      <h2 className="heading" id={`guide-${tab}`}>使用说明</h2>
      <dl className="dc-kv">{GUIDE[tab].rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p className="dc-caption">{GUIDE[tab].note}</p>
    </section>
  );
}

// One bar of a Progress: its name, the number on the right, and how full; `over` turns it red with what to do.
function Bar({ name, value, max, text, label, over }: { name: string; value: number; max: number; text: string; label?: string; over?: string }) {
  return (
    <div className={`dc-progress ${over ? 'is-danger' : ''}`}>
      <div className="dc-progress-head"><span>{name}</span><b>{text}</b></div>
      <div className="dc-progress-track" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label ?? name}>
        <div className="dc-progress-fill" style={{ '--value': Math.min(1, max ? value / max : 0) } as React.CSSProperties} />
      </div>
      {over && <p className="dc-caption is-danger"><Icon name="warning" />{over}</p>}
    </div>
  );
}

// What a sent or taken pickup holds, under its list: 3 个文件，合计 24.6 MB；文字 62 字.
const pickupTotal = (p: Pickup) => contentsTotal(p.files, textChars(p.text ?? ''));

// Whether the moment `ms` has come.
const past = (ms: number) => Date.now() >= ms;

// Runs `then` at the moment `iso` (RATE_LIMITED's retry_at).
const at = (iso: unknown, then: () => void) => setTimeout(then, Math.max(0, Date.parse(String(iso)) - Date.now()));

// PUT one file to its signed upload address (PHASE-2.md §15 文件传输的调用流程), reporting progress; true when stored.
// 30 seconds without progress (the network gone, the device asleep) stops it: false, 没有传完, to try again.
function put(item: Item, url: string, progress: (p: number) => void) {
  return new Promise<boolean>((resolve) => {
    const xhr = new XMLHttpRequest();
    const watch = stallWatch(() => xhr.abort());
    const end = (stored: boolean) => {
      watch.stop();
      resolve(stored);
    };
    xhr.open('PUT', location.origin + url);
    xhr.setRequestHeader('Content-Type', item.file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => {
      watch.progress();
      if (e.lengthComputable) progress(Math.floor((e.loaded / e.total) * 100));
    };
    xhr.onload = () => end(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => end(false);
    xhr.onabort = () => end(false);
    xhr.ontimeout = () => end(false);
    xhr.send(item.file);
  });
}

// 文件传输 (/transfer, design system FileTransfer): send files, a text or both for a 4-digit pickup code, or take them with one; no
// sign-in. ?code= opens 接收 with the code and takes it at once. Each tab: the steps and the step at hand on the left,
// 这次的额度 and 使用说明 on the right (7 : 5 on a computer, one column below that).
export default function Transfer() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [tab, setTab] = useState<'send' | 'receive'>(params.code ? 'receive' : 'send');
  return (
    <div className="dc-app">
      <header className="dc-top">
        <button className="dc-icon-btn" type="button" aria-label="返回登录" onClick={() => router.replace('/login')}><Icon name="back" /></button>
        <h1 className="dc-top-title title">文件传输<span className="dc-top-sub">文件保留 7 天</span></h1>
      </header>
      <main className="dc-content">
        <div className="dc-tabs" role="tablist" aria-label="文件传输">
          {(['send', 'receive'] as const).map((k) => (
            <button key={k} className="dc-tabs-item" role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)}>
              {k === 'send' ? '发送' : '接收'}
            </button>
          ))}
        </div>
        {/* Both stay mounted, so switching tabs keeps a send under way and the files taken. */}
        <div role="tabpanel" aria-label="发送" hidden={tab !== 'send'}><Send /></div>
        <div role="tabpanel" aria-label="接收" hidden={tab !== 'receive'}><Receive initial={codeDigits(params.code ?? '')} /></div>
      </main>
    </div>
  );
}

function Send() {
  const [items, setItems] = useState<Item[]>([]);
  const [text, setText] = useState('');
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [pickup, setPickup] = useState<Pickup | null>(null);
  const [toast, setToast] = useState(false);
  // The send create_transfer opened: its id, until when it takes uploads (its upload addresses last as long), and each
  // file's number and upload address, by the item's key.
  type Sending = { id: string; until: number; files: Map<number, { seq: number; url: string }> };
  const [sending, setSending] = useState<Sending | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  const touch = matchMedia('(pointer: coarse)').matches;
  const now = useMinute();

  // Leaving while a file is uploading asks first; the files sent so far get no code. Once the upload stops (sent,
  // failed, stalled) leaving asks nothing.
  const putting = items.some((i) => i.status === 'uploading');
  useEffect(() => {
    if (!putting) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', ask);
    return () => removeEventListener('beforeunload', ask);
  }, [putting]);

  const files = items.map((i) => ({ name: i.file.name, size: i.file.size }));
  const limit = tooLarge(files);
  const total = files.reduce((s, f) => s + f.size, 0);
  const failed = items.some((i) => i.status === 'failed');
  // Every file is up but no code came (finish_transfer refused, e.g. STORAGE_FULL): the files stay 已上传, and the
  // button only asks for the code again.
  const uploaded = !!sending && items.length > 0 && items.every((i) => i.status === 'done');
  const locked = busy || !!sending;
  // The text goes with the send (only spaces and line breaks is none), counted as the server counts it.
  const written = textChars(text);
  const textOver = written > MAX_TEXT;
  const set = (key: number, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  // The send is gone (past 2 hours, or the server no longer has it), or no longer holds these files: the list stays, all
  // of it waiting again, and 上传 starts a new send.
  const restart = () => {
    setSending(null);
    setItems((list) => list.map((i) => ({ ...i, status: 'ready', progress: 0 })));
  };
  // A file not sent yet comes off the list; one that failed in a send under way takes the send with it.
  function remove(item: Item) {
    setItems((list) => list.filter((x) => x.key !== item.key));
    if (item.status === 'failed') {
      setProblem(null);
      restart();
    }
  }

  function add(list: FileList | null) {
    if (!list || locked) return;
    setProblem(null);
    setItems((now) => [...now, ...[...list].map((file) => ({ key: nextKey.current++, file, status: 'ready' as const, progress: 0 }))]);
  }

  // One file after another; a file that fails is left for 重试未传完的 and the next goes on. A text alone uploads
  // nothing: finish_transfer gives the code at once.
  async function upload() {
    if (busy || limit || textOver || !items.length && !written) return;
    setBusy(true);
    setProblem(null);
    const todo = items.filter((i) => i.status !== 'done');
    setItems((list) => list.map((i) => (i.status === 'done' ? i : { ...i, status: 'waiting', progress: 0 })));
    let s = sending;
    let ok = true;
    try {
      // A send past its 2 hours takes no more uploads: its addresses have expired with it.
      if (s && past(s.until)) throw new AppError('TRANSFER_NOT_FOUND');
      if (!s) {
        const t = await call<{ id: string; upload_until: string; files: { seq: number; url: string }[] }>('create_transfer', { p_files: files, p_text: written ? text : null });
        setSending(s = { id: t.id, until: Date.parse(t.upload_until), files: new Map(items.map((i, n) => [i.key, t.files.find((f) => f.seq === n + 1)!])) });
      }
      for (const i of todo) {
        set(i.key, { status: 'uploading', progress: 0 });
        const stored = await put(i, s.files.get(i.key)!.url, (p) => set(i.key, { progress: p }));
        set(i.key, stored ? { status: 'done', progress: 100 } : { status: 'failed' });
        ok &&= stored;
      }
      // Asked even when a file failed: the server says which are missing, or that the send is gone.
      setPickup(await call<Pickup>('finish_transfer', { p_id: s.id }));
    } catch (e) {
      // Files that never started go back to waiting for the next try.
      setItems((list) => list.map((i) => (i.status === 'waiting' || i.status === 'uploading' ? { ...i, status: s ? 'failed' : 'ready', progress: 0 } : i)));
      if (e instanceof AppError && e.code === 'TRANSFER_INCOMPLETE' && s) {
        const missing = new Set((e.detail.missing ?? []) as number[]);
        const seqs = s.files;
        setItems((list) => list.map((i) => (missing.has(seqs.get(i.key)?.seq ?? 0) ? { ...i, status: 'failed' } : i)));
      }
      // The send expired (2 hours) or the server no longer has it: start a new one with the same files.
      if (e instanceof AppError && e.code === 'TRANSFER_NOT_FOUND') restart();
      if (e instanceof AppError && e.code === 'RATE_LIMITED') {
        setBlocked(true);
        at(e.detail.retry_at, () => setBlocked(false));
      }
      // A file that failed is 没有传完 whatever the check after it ran into.
      const code = e instanceof AppError ? e.code : '';
      setProblem(!ok && code !== 'TRANSFER_NOT_FOUND' && code !== 'RATE_LIMITED' ? explain('TRANSFER_INCOMPLETE') : failure(e, 'send'));
    } finally {
      setBusy(false);
    }
  }

  function again() {
    setSending(null);
    setItems([]);
    setText('');
    setPickup(null);
    setProblem(null);
  }
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => setToast(true), () => {});

  if (pickup) {
    return (
      <div className="dc-split">
        <div className="dc-stack">
          <Steps names={SEND_STEPS} at={2} />
          <section className="dc-card dc-pickup dc-enter">
            <h2 className="heading">取件码</h2>
            <p className="dc-pickup-code" aria-label={`取件码 ${pickup.code}`}>{[...pickup.code].map((c, i) => <span key={i}>{c}</span>)}</p>
            <p className="dc-pickup-due">{due(pickup.expires_at)}</p>
            <p className="dc-caption">{remaining(pickup.expires_at, now)}</p>
            <div className="dc-pickup-actions">
              <button className="dc-btn dc-btn-secondary dc-btn-sm" type="button" onClick={() => copy(pickup.code)}>复制取件码</button>
              <button className="dc-btn dc-btn-secondary dc-btn-sm" type="button"
                onClick={() => copy(`${location.origin}/transfer?code=${pickup.code}`)}>复制链接</button>
              <button className="dc-btn dc-btn-ghost dc-btn-sm" type="button" onClick={again}>再发一批</button>
            </div>
            {toast && <Toast text="已复制" onDone={() => setToast(false)} />}
          </section>
          <ul className="dc-list" aria-label="这次发出的内容">
            {pickup.text && (
              <li>
                <div className="dc-list-item">
                  <span className="dc-list-icon"><Icon name="file-text" /></span>
                  <span><span className="dc-file-name">文字</span><small>{chars(textChars(pickup.text))} 字</small></span>
                </div>
              </li>
            )}
            {pickup.files.map((f) => (
              <li key={f.seq}>
                <div className="dc-list-item">
                  <span className="dc-list-icon"><Icon name={fileIcon(f.name)} /></span>
                  <span><span className="dc-file-name">{f.name}</span><small>{formatSize(f.size)}</small></span>
                </div>
              </li>
            ))}
          </ul>
          <p className="dc-caption">{pickupTotal(pickup)}</p>
        </div>
        <div className="dc-stack is-sticky"><Guide tab="send" /></div>
      </div>
    );
  }

  const shown = problem ?? (limit && explain('FILE_TOO_LARGE', limit))
    ?? (textOver && explain('INVALID_INPUT', { field: 'text', max: MAX_TEXT, count: written, transfer: 'send' }));
  // A text alone has nothing to upload: it stays at 添加内容 while its code is asked for.
  const uploading = (busy || !!sending) && items.length > 0;
  const progress = sendProgress(items.map((i) => ({ size: i.file.size, status: i.status, progress: i.progress })));
  return (
    <>
      <div className="dc-split">
        <div className="dc-stack">
          <Steps names={SEND_STEPS} at={uploading ? 1 : 0} />
          {shown && <Notice tone="danger" title={shown.title}>{shown.text}</Notice>}
          {uploading ? (
            <section className="dc-card">
              <Bar name={`还剩 ${progress.left} 个文件`} value={progress.percent} max={100} text={`${progress.percent}%`} label="全部文件的上传进度" />
              <span className="dc-progress-note">已传 {formatSize(progress.sent)}，共 {formatSize(progress.total)}</span>
            </section>
          ) : (
            <div className={`dc-drop ${over ? 'is-over' : ''}`}
              onDragOver={(e: DragEvent) => { e.preventDefault(); if (!locked) setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e: DragEvent) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
              <Icon name="upload" />
              <p>{touch ? '选择要发送的文件' : '把文件拖到这里'}</p>
              <button className="dc-btn dc-btn-secondary" type="button" disabled={locked} onClick={() => picker.current?.click()}>选择文件</button>
              <small>至多 20 个，每个 100 MB 以内，合计 200 MB 以内</small>
              <input ref={picker} type="file" multiple hidden onChange={(e: ChangeEvent<HTMLInputElement>) => { add(e.target.files); e.target.value = ''; }} />
            </div>
          )}
          {items.length > 0 && (
            <ul className="dc-list" aria-label="要发送的文件">
              {items.map((i) => {
                const size = formatSize(i.file.size);
                const bar = i.status === 'waiting' || i.status === 'uploading' || i.status === 'failed';
                return (
                  <li key={i.key}>
                    <div className="dc-list-item">
                      <span className="dc-list-icon"><Icon name={fileIcon(i.file.name)} /></span>
                      <span>
                        <span className="dc-file-name">{i.file.name}</span>
                        <small>{i.status === 'uploading' ? `${size} · ${i.progress}%` : i.status === 'waiting' ? `${size} · 等待上传`
                          : i.status === 'failed' ? `${size} · 没有传完` : size}</small>
                        {i.status === 'ready' && i.file.size > MAX_FILE && <span className="dc-tag dc-tag-danger"><Icon name="warning" />超过 100 MB</span>}
                        {bar && (
                          <div className="dc-progress-track" role="progressbar" aria-valuenow={i.progress} aria-valuemin={0} aria-valuemax={100}
                            aria-label={`${i.file.name} 的上传进度`}>
                            <div className="dc-progress-fill" style={{ '--value': i.progress / 100 } as React.CSSProperties} />
                          </div>
                        )}
                      </span>
                      {i.status === 'done' && <span className="dc-tag dc-tag-success"><Icon name="check" />已上传</span>}
                      {i.status === 'failed' && !busy && (
                        <button className="dc-btn dc-btn-ghost dc-btn-sm" type="button" onClick={upload}><Icon name="retry" />重试</button>
                      )}
                      {(i.status === 'ready' && !locked || i.status === 'failed' && !busy) && (
                        <button className="dc-icon-btn" type="button" aria-label={`移除 ${i.file.name}`} onClick={() => remove(i)}><Icon name="close" /></button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {/* 文字: read-only while a send is under way or has failed files; it goes with that send, not on its own. */}
          <label className={`dc-field ${textOver ? 'is-error' : ''}`}>
            <span className="dc-field-label">文字</span>
            <span className="dc-input-wrap dc-input-area">
              <textarea className="dc-input" rows={4} autoComplete="off" aria-describedby="send-text-hint" readOnly={locked}
                value={text} onChange={(e) => { setText(e.target.value); if (problem?.title === '文字太长') setProblem(null); }} />
            </span>
            <span className="dc-field-hint" id="send-text-hint">
              {textOver ? <><Icon name="warning" />超出 {chars(written - MAX_TEXT)} 字，一次至多 10,000 字，请删去一些或分几次发送。</> : '可以只发文字，不带文件。'}
              <span className="dc-field-count">{chars(written)} / 10,000 字</span>
            </span>
          </label>
        </div>
        <div className="dc-stack is-sticky">
          {(items.length > 0 || written > 0) && !uploading && !busy && (
            <section className="dc-card dc-stack" aria-labelledby="quota">
              <h2 className="heading" id="quota">这次的额度</h2>
              {items.length > 0 && (
                <>
                  <Bar name="文件个数" value={items.length} max={MAX_FILES} text={`${items.length} / ${MAX_FILES}`}
                    over={items.length > MAX_FILES ? `超出 ${items.length - MAX_FILES} 个，请移除一些文件。` : undefined} />
                  <Bar name="合计大小" value={Math.round((total / MB) * 10) / 10} max={MAX_TOTAL / MB} text={`${formatSize(total)} / 200 MB`}
                    over={total > MAX_TOTAL ? `超出 ${formatSize(total - MAX_TOTAL)}，请移除一些文件。` : undefined} />
                </>
              )}
              {written > 0 && (
                <Bar name="文字" value={written} max={MAX_TEXT} text={`${chars(written)} / 10,000 字`}
                  over={textOver ? `超出 ${chars(written - MAX_TEXT)} 字，请删去一些文字。` : undefined} />
              )}
            </section>
          )}
          <Guide tab="send" />
        </div>
      </div>
      <div className="dc-actions">
        <button className={`dc-btn dc-btn-primary ${busy ? 'is-loading' : ''}`} type="button"
          disabled={!items.length && !written || !!limit || textOver || busy || blocked} onClick={upload}>
          <Icon name="upload" />{busy ? (items.length ? '正在上传' : '正在发送') : failed ? '重试未传完的' : uploaded ? '再生成取件码'
            : items.length ? `上传 ${items.length} 个文件` : written ? '发送文字' : '上传'}
        </button>
      </div>
    </>
  );
}
const SEND_STEPS = ['添加内容', '上传', '告诉对方取件码'];

function Receive({ initial }: { initial: string }) {
  const [digits, setDigits] = useState(() => [...initial.padEnd(4, ' ')].map((c) => c.trim()));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<(Problem & { n: number }) | null>(null);
  const [locked, setLocked] = useState(false);
  const [pickup, setPickup] = useState<Pickup | null>(null);
  const [toast, setToast] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const code = digits.join('');
  const now = useMinute();

  async function take(c = code) {
    if (busy || c.length !== 4) return;
    setBusy(true);
    try {
      setPickup(await call<Pickup>('open_transfer', { p_code: c }));
      setProblem(null);
    } catch (e) {
      setPickup(null);
      setProblem({ ...failure(e, 'receive'), n: (problem?.n ?? 0) + 1 });
      // A network failure keeps the code to try again.
      if (!(e instanceof AppError && e.code === 'NETWORK')) setDigits(['', '', '', '']);
      if (e instanceof AppError && e.code === 'RATE_LIMITED') {
        setLocked(true);
        at(e.detail.retry_at, () => setLocked(false));
      }
    } finally {
      setBusy(false);
    }
  }
  // After a refusal the boxes are drawn anew (the shake replays): focus goes back to the first.
  const refused = problem?.n;
  useEffect(() => { if (refused) boxes.current[0]?.focus(); }, [refused]);
  // ?code=: take it at once.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the code in the address is taken once, on opening
    if (initial.length === 4) take(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A digit moves to the next box; pasting 4 digits fills them all.
  function type(at: number, text: string) {
    const typed = codeDigits(text);
    const next = [...digits];
    if (typed.length > 1) [...typed].forEach((d, i) => { if (at + i < 4) next[at + i] = d; });
    else next[at] = typed;
    setDigits(next);
    if (typed) boxes.current[Math.min(3, at + typed.length)]?.focus();
  }
  function back(at: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[at] && at > 0) boxes.current[at - 1]?.focus();
    if (e.key === 'Enter') take();
  }

  // A pickup that expired after it was taken says so instead of downloading.
  function download(e: React.MouseEvent) {
    if (pickup && Date.parse(pickup.expires_at) <= Date.now()) {
      e.preventDefault();
      setPickup(null);
      setProblem({ ...explain('TRANSFER_NOT_FOUND', { transfer: 'receive' }), n: (problem?.n ?? 0) + 1 });
    }
  }

  return (
    <div className="dc-split">
      <div className="dc-stack">
        <Steps names={['输入取件码', '查看和下载']} at={pickup ? 1 : 0} />
        {problem && <Notice tone="danger" title={problem.title}>{problem.text}</Notice>}
        <section className="dc-card dc-stack">
          <fieldset key={problem?.n} className={`dc-code ${problem ? 'is-error' : ''}`} aria-label="取件码" disabled={locked}>
            {digits.map((d, i) => (
              <input key={i} ref={(el) => { boxes.current[i] = el; }} inputMode="numeric" maxLength={i === 0 ? 4 : 1} value={d}
                aria-label={`取件码第 ${i + 1} 位`} name={`pickup-${i + 1}`}
                autoComplete="off" autoCorrect="off" spellCheck={false} data-form-type="other"
                onChange={(e) => type(i, e.target.value)} onPaste={(e) => { e.preventDefault(); type(i, e.clipboardData.getData('text')); }}
                onKeyDown={(e) => back(i, e)} onFocus={(e) => e.target.select()} />
            ))}
          </fieldset>
          <button className={`dc-btn dc-btn-primary dc-btn-block ${busy ? 'is-loading' : ''}`} type="button"
            disabled={code.length !== 4 || busy || locked} onClick={() => take()}>取件</button>
          <p className="dc-caption">取件码在生成后 7 天内有效。</p>
        </section>
        {pickup && (
          <>
            <div className="dc-stack">
              <p className="dc-pickup-due">{due(pickup.expires_at)}</p>
              <p className="dc-caption">{remaining(pickup.expires_at, now)}，有效期内可以反复下载。</p>
            </div>
            {/* The text as plain text: kept as written, no HTML, addresses not made links. */}
            {pickup.text && (
              <section className="dc-stack" aria-labelledby="receive-text">
                <div className="dc-section-head">
                  <h2 className="heading" id="receive-text">文字 <small className="dc-caption">{chars(textChars(pickup.text))} 字</small></h2>
                  <button className="dc-btn dc-btn-secondary dc-btn-sm" type="button"
                    onClick={() => navigator.clipboard.writeText(pickup.text!).then(() => setToast(true), () => {})}>复制文字</button>
                </div>
                <div className="dc-transfer-text" tabIndex={0} role="region" aria-labelledby="receive-text">{pickup.text}</div>
                {toast && <Toast text="已复制" onDone={() => setToast(false)} />}
              </section>
            )}
            {pickup.files.length > 0 && <ul className="dc-list" aria-label="文件">
              {pickup.files.map((f) => (
                <li key={f.seq}>
                  <div className="dc-list-item">
                    <span className="dc-list-icon"><Icon name={fileIcon(f.name)} /></span>
                    <span><span className="dc-file-name">{f.name}</span><small>{formatSize(f.size)}</small></span>
                    <a className="dc-btn dc-btn-secondary dc-btn-sm" href={location.origin + f.url} download={f.name}
                      aria-label={`下载 ${f.name}`} onClick={download}><Icon name="download" />下载</a>
                  </div>
                </li>
              ))}
            </ul>}
            <p className="dc-caption">{pickupTotal(pickup)}</p>
          </>
        )}
      </div>
      <div className="dc-stack is-sticky"><Guide tab="receive" /></div>
    </div>
  );
}
