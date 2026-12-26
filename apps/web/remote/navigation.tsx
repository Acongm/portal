import { createContext, use, useSyncExternalStore, type ReactNode } from 'react';
import { FrameworkProvider, type Framework } from 'fumadocs-core/framework';
import type { ProjectBridge } from '@acongm-peng/platform-header/remote';

const Navigation = createContext<ProjectBridge | null>(null);
export const useBridge = () => {
  const bridge = use(Navigation);
  if (!bridge) throw new Error('Portal navigation is unavailable');
  return bridge;
};

export const useLocation = () => {
  const bridge = useBridge();
  return useSyncExternalStore(bridge.subscribe, bridge.getSnapshot);
};

const usePathname = () => useLocation().localPath.split(/[?#]/, 1)[0];
const useParams = () => ({ slug: usePathname().split('/').slice(2) });
const useRouter = () => {
  const bridge = useBridge();
  return { push: bridge.open, refresh: () => bridge.open(bridge.getSnapshot().localPath, true) };
};

// Fumadocs 共用原站路径判断当前文章。只在渲染链接及实际导航时转换为宿主地址。
const Link: NonNullable<Framework['Link']> = ({ href, onClick, prefetch: _, ...props }) => {
  const bridge = useBridge();
  if (!href || !/^\/(?:docs(?:\/|$)|$)/.test(href)) {
    return <a {...props} href={href} onClick={onClick} />;
  }
  return (
    <a {...props} href={bridge.href(href)} onClick={(event) => {
      onClick?.(event);
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
          event.altKey || event.shiftKey || props.download || props.target === '_blank') return;
      event.preventDefault();
      bridge.open(href);
    }} />
  );
};

const Image: NonNullable<Framework['Image']> = ({ src, alt, priority, ...props }) => {
  const path = typeof src === 'string' && /^\/(?!\/)/.test(src) ? new URL(src, __webpack_public_path__).href : src;
  return <img {...props} src={typeof path === 'string' ? path : undefined} alt={alt} fetchPriority={priority ? 'high' : undefined} />;
};

const framework = { usePathname, useParams, useRouter, Link, Image };

export const PortalNavigation = ({ bridge, children }: { bridge: ProjectBridge; children: ReactNode }) => (
  <Navigation value={bridge}>
    <FrameworkProvider {...framework}>{children}</FrameworkProvider>
  </Navigation>
);
