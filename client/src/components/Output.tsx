import { useState, type ReactNode } from 'react';
import { printPages, savePdf } from '@/lib/doc';
import { AppError, explain } from '@/lib/errors';
import type { PdfPage } from '@/lib/pdf';
import { ConfirmSheet } from './Sheet';
import { Icon, Notice } from './ui';

// 打印弹窗 (design system OutputSheet): every printed document (PDF) is offered both ways, 打印 at once or 下载 PDF to
// keep, the same A4 file. Under the text the file by its name, then `options` (Checkboxes); `make` draws its pages and
// may fail (the network), and then says why in the sheet, which stays open; `problem` is one the caller met (another
// way on failing). `more` goes under the buttons past a rule (流水's 下载 Excel).
export function OutputSheet({ title, text, name, make, onClose, onDone, options, more, problem: theirs }: {
  title: string; text: ReactNode; name: string; make: () => Promise<PdfPage[]>; onClose: () => void; onDone?: (how: 'print' | 'pdf') => void;
  options?: ReactNode; more?: ReactNode; problem?: { title: string; text: string } | null;
}) {
  const [busy, setBusy] = useState<'print' | 'pdf' | null>(null);
  const [problem, setProblem] = useState<{ title: string; text: string } | null>(null);
  async function go(how: 'print' | 'pdf') {
    setBusy(how);
    setProblem(null);
    try {
      const pages = await make();
      if (how === 'pdf') savePdf(pages, name);
      else await printPages(pages);
      onDone?.(how);
    } catch (err) {
      setProblem(err instanceof AppError ? explain(err.code, err.detail) : { title: '文件未能生成', text: '请检查网络后再试一次。' });
    } finally {
      setBusy(null);
    }
  }
  const shown = problem ?? theirs;
  return (
    <ConfirmSheet title={title} text={text} confirm={busy ? '正在生成' : '打印'} busy={!!busy} hold
      alt={{ label: '下载 PDF', onClick: () => go('pdf'), loading: busy === 'pdf' }}
      foot={more && <div className="dc-output-more">{more}</div>} onClose={onClose} onConfirm={() => go('print')}>
      <div className="dc-sheet-body dc-output-file">
        <Icon name="file-text" />
        <span><b>{name}</b><small>A4 · 打印和 PDF 是同一份</small></span>
      </div>
      {options && <div className="dc-sheet-body dc-output-options">{options}</div>}
      {shown && <div className="dc-sheet-body"><Notice tone="danger" title={shown.title}>{shown.text}</Notice></div>}
    </ConfirmSheet>
  );
}
