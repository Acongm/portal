import { lazy, Suspense, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { RootProvider } from 'fumadocs-ui/provider/base';
import type { RemoteProps } from '@acongm-peng/platform-header/remote';
import { resolveTheme } from '@acongm-peng/platform-header/theme';
import HomePage from '@/components/home-page';
import { HeaderBindings } from './header';
import { PortalNavigation, useLocation } from './navigation';
import { ReadingBoundary, ReadingPlaceholder, ReadingPosition, type ReadingProps } from './reading';
import './styles.css';

const instances = new WeakMap<HTMLElement, () => void>();

const Documents = (props: ReadingProps & { onRetry?: () => void }) => {
  // 只在首次进入文档或加载索引失败重试时创建，切换正文时保留整个目录。
  const [Reader] = useState(() => lazy(() => import('./documents')));
  return (
    <Suspense fallback={<ReadingPlaceholder />}>
      <Reader {...props} />
    </Suspense>
  );
};

const Content = ({ container, onRetry }: { container: HTMLElement; onRetry?: () => void }) => {
  const { localPath } = useLocation();
  const [positions] = useState(() => new Map<string, number>());
  const home = localPath.split(/[?#]/, 1)[0] === '/';
  return (
    <ReadingBoundary key={home ? 'home' : 'docs'} path={localPath} onRetry={onRetry}>
      {home ? (
        <>
          <HeaderBindings />
          <HomePage />
          <ReadingPosition container={container} positions={positions} />
        </>
      ) : (
        <Documents container={container} positions={positions} onRetry={onRetry} />
      )}
    </ReadingBoundary>
  );
};

// 新宿主把文档统一分发到 docs，切换时由宿主控制可见性，保留内容直到下一页就绪。
// 旧宿主可同时挂载两份文档，仍需摘下非活动容器，避免目录与锚点 ID 冲突。
export const mount = (
  element: HTMLElement,
  { bridge, reloadModule }: RemoteProps & { reloadModule?: () => void },
) => {
  if (instances.has(element)) return;
  const retained = Boolean(element.closest('[data-project="portal"], [data-project="docs"]'));
  const container = document.createElement('div');
  const view = document.createElement('div');
  container.append(view);
  const root = createRoot(view);
  const system = matchMedia('(prefers-color-scheme: dark)');
  const sync = () => {
    const { theme, active } = bridge.getSnapshot();
    const color = resolveTheme(theme);
    container.classList.add('ac-portal-remote');
    container.classList.toggle('dark', color === 'dark');
    container.dataset.theme = color;
    if (retained || active) {
      if (!container.parentNode) element.append(container);
    } else {
      container.remove();
    }
  };
  sync();
  const unsubscribe = bridge.subscribe(sync);
  system.addEventListener('change', sync);
  instances.set(element, () => {
    unsubscribe();
    system.removeEventListener('change', sync);
    root.unmount();
    container.remove();
  });
  root.render(
    <PortalNavigation bridge={bridge}>
      <RootProvider
        theme={{ enabled: false }}
        search={{
          preload: false,
          hotKey: [{ key: () => false, display: null }],
          options: { api: bridge.apiBase + '/search' },
        }}
      >
        <Content container={container} onRetry={reloadModule} />
      </RootProvider>
    </PortalNavigation>,
  );
};

export const unmount = (element: HTMLElement) => {
  instances.get(element)?.();
  instances.delete(element);
};
