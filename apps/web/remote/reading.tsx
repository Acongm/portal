import { Component, type ReactNode, useLayoutEffect } from 'react';
import { useBridge, useLocation } from './navigation';
import { HeaderBindings } from './header';

export type ReadingProps = {
  container: HTMLElement;
  positions: Map<string, number>;
};

// 章节索引和正文分别按需下载。索引就绪后，只有正文区域继续显示占位。
export const ReadingPlaceholder = ({ title }: { title?: string }) => (
  <div
    role="progressbar"
    aria-busy="true"
    aria-label={title ?? '文档'}
    className="mx-auto flex w-full max-w-[80rem] flex-col gap-4 p-3 [grid-area:main] md:px-6 md:pt-8 xl:px-8 xl:pt-14"
  >
    {title ? <span className="text-[1.75em] font-semibold">{title}</span> : null}
    <div aria-hidden className="space-y-4 motion-safe:animate-pulse">
      {!title && <div className="h-8 w-1/3 rounded-md bg-fd-muted" />}
      <div className="h-4 w-2/3 rounded-md bg-fd-muted" />
      <div className="h-4 rounded-md bg-fd-muted" />
      <div className="h-4 w-5/6 rounded-md bg-fd-muted" />
      <div className="h-4 w-3/4 rounded-md bg-fd-muted" />
    </div>
  </div>
);

// 每个项目实例独立记录阅读位置。只在正文已提交且实例可见时恢复，
// 避免 Suspense 占位或切换项目隐藏容器时的零高度覆盖阅读记录。
export const ReadingPosition = ({ container, positions }: ReadingProps) => {
  const bridge = useBridge();
  const { localPath, active } = useLocation();
  useLayoutEffect(() => {
    const viewport = container.closest<HTMLElement>('.remote-slot');
    if (!active || !viewport) return;
    const previous = positions.get(localPath);
    const hash = new URL(localPath, location.href).hash.slice(1);
    if (previous !== undefined) {
      viewport.scrollTop = previous;
    } else if (hash) {
      let id = hash;
      try {
        id = decodeURIComponent(hash);
      } catch {
        // 用户复制的锚点可能含未编码的百分号。
      }
      container.querySelector('#' + CSS.escape(id))?.scrollIntoView();
    } else {
      viewport.scrollTop = 0;
    }

    const remember = () => {
      const current = bridge.getSnapshot();
      if (current.active && current.localPath === localPath && !viewport.hidden && container.isConnected) {
        positions.set(localPath, viewport.scrollTop);
      }
    };
    viewport.addEventListener('scroll', remember, { passive: true });
    return () => viewport.removeEventListener('scroll', remember);
  }, [localPath, active, positions, container, bridge]);
  return null;
};

// 独立 React 根内的异步分块失败无法由宿主的 ErrorBoundary 捕获。
// 若宿主提供了跨版本刷新回调，则刷新远端清单并重新挂载当前实例；否则仅重试当前内容。
export class ReadingBoundary extends Component<{
  path: string;
  onRetry?: () => void;
  insideLayout?: boolean;
  children: ReactNode;
}> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const retry = () => {
      if (this.props.onRetry) this.props.onRetry();
      else this.setState({ failed: false });
    };
    return (
      <>
        {!this.props.insideLayout && <HeaderBindings />}
        <section role="alert" className="flex items-center gap-4 p-6 [grid-area:main]">
          <button type="button" onClick={retry}>重试</button>
          <a href={new URL(this.props.path, __webpack_public_path__).href}>打开原文</a>
        </section>
      </>
    );
  }
}
