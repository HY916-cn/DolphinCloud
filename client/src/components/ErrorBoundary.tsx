import { Component, createContext, use, type ReactNode } from 'react';
import { Icon } from './ui';

// Whether a page is drawn inside the shell (Shell provides it): there 页面出错了 takes the content area only.
export const InShell = createContext(false);

// 页面出错了 (design system EmptyState): a page that throws while rendering shows this card instead of a blank screen.
// Inside the shell it takes the content area and the navigation stays; outside it (before sign-in) the whole page.
// The error itself is not shown; 重新加载 reloads the page.
export function PageFailed() {
  const card = (
    <div className="dc-empty" role="alert">
      <span className="dc-empty-icon"><Icon name="warning" /></span>
      <h3>页面出错了</h3>
      <p>请重新加载。没有提交的内容需要重新填写。</p>
      <button className="dc-btn dc-btn-primary" type="button" onClick={() => location.reload()}>重新加载</button>
    </div>
  );
  return use(InShell) ? <main className="dc-content">{card}</main> : <div className="dc-app"><main className="dc-content">{card}</main></div>;
}

// The same card for what the router's own per-page boundary (the root layout's Slot) does not reach: a page's content
// under its title bar (Page), and the layouts themselves (the root layout).
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error(error);
  }
  render() {
    return this.state.failed ? <PageFailed /> : this.props.children;
  }
}
