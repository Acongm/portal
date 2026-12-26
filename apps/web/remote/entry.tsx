import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { RootProvider } from 'fumadocs-ui/provider/base';
import type { RemoteProps } from '@acongm-peng/platform-header/remote';
import { resolveTheme } from '@acongm-peng/platform-header/theme';
import HomePage from '@/components/home-page';
import { HeaderBindings } from './header';
import { PortalNavigation, useLocation } from './navigation';
import './styles.css';

const Documents = lazy(() => import('./documents'));
const instances = new WeakMap<HTMLElement, () => void>();

const Content = ({ container }: { container: HTMLElement }) => {
  const { localPath } = useLocation();
  if (localPath.split(/[?#]/, 1)[0] === '/') {
    return <><HeaderBindings /><HomePage /></>;
  }
  return <Documents container={container} />;
};

// 两个入口共用联邦容器，各自持有 React 19 根与阅读状态。离开时摘下 DOM，避免同名
// Fumadocs 目录、锚点和浮层互相命中；只在宿主主动释放时销毁组件。
export const mount = (element: HTMLElement, { bridge }: RemoteProps) => {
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
        <Suspense fallback={<progress />}>
          <Content container={container} />
        </Suspense>
      </RootProvider>
    </PortalNavigation>,
  );
};

export const unmount = (element: HTMLElement) => {
  instances.get(element)?.();
  instances.delete(element);
};
