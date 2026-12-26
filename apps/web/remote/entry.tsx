import { lazy, Suspense, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { RootProvider } from 'fumadocs-ui/provider/base';
import type { RemoteProps } from '@acongm-peng/platform-header/remote';
import { resolveTheme } from '@acongm-peng/platform-header/theme';
import HomePage from '@/components/home-page';
import { HeaderBindings } from './header';
import { PortalNavigation, useLocation } from './navigation';
import { ReadingBoundary, ReadingPosition } from './reading';
import './styles.css';

const instances = new WeakMap<HTMLElement, () => void>();

const Page = ({ pathname, container, positions }: {
  pathname: string;
  container: HTMLElement;
  positions: Map<string, number>;
}) => {
  // 在 Suspense 的父级保存加载器，避免首次挂起时反复创建；重试和切文章才会创建新加载器。
  const [Document] = useState(() => lazy(async () => {
    const { loadDocument } = await import('./documents');
    return loadDocument(pathname);
  }));
  return (
    <Suspense fallback={<progress />}>
      {pathname === '/' ? <><HeaderBindings /><HomePage /></> : <Document container={container} />}
      <ReadingPosition container={container} positions={positions} />
    </Suspense>
  );
};

const Content = ({ container, onRetry }: { container: HTMLElement; onRetry?: () => void }) => {
  const { localPath } = useLocation();
  const [positions] = useState(() => new Map<string, number>());
  const pathname = localPath.split(/[?#]/, 1)[0];
  return (
    <ReadingBoundary key={pathname} path={localPath} onRetry={onRetry}>
      <Page pathname={pathname} container={container} positions={positions} />
    </ReadingBoundary>
  );
};

// 两个入口共用联邦容器，各自持有 React 19 根与阅读状态。离开时摘下 DOM，避免同名
// Fumadocs 目录、锚点和浮层互相命中；只在宿主主动释放时销毁组件。
export const mount = (
  element: HTMLElement,
  { bridge, reloadModule }: RemoteProps & { reloadModule?: () => void },
) => {
  if (instances.has(element)) return;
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
    if (active && !container.parentNode) element.append(container);
    if (!active) container.remove();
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
