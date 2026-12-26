import type { BaseLayoutProps, LinkItemType } from 'fumadocs-ui/layouts/shared';
import { getDomainNavLinks } from '@/lib/domain-nav-links';
import { PortalNavBrand } from '@/components/portal-nav-brand';

export function baseOptions(): BaseLayoutProps {
  const links = getDomainNavLinks().flatMap<LinkItemType>((item) => {
    if (item.type !== 'menu' || !item.url) return [item];
    return [
      item,
      { type: 'main', on: 'menu', text: item.text, url: item.url, icon: item.icon },
    ];
  });
  return {
    nav: { title: <PortalNavBrand />, url: '/' },
    links,
    searchToggle: { enabled: true },
    themeSwitch: { mode: 'light-dark-system' },
  };
}
