import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { getDomainNavLinks } from '@/lib/domain-nav-links';
export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: null,
      url: '/',
    },
    // 领域二级菜单：Fumadocs 原生 card 网格（icon / 标题 / 描述）
    links: [...getDomainNavLinks()],
    searchToggle: {
      enabled: true,
    },
    themeSwitch: { enabled: false },
  };
}
