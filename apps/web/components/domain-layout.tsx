'use client';

import type { ReactNode } from 'react';
import type { Root } from 'fumadocs-core/page-tree';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { docDomains, getDomainHref } from '@/lib/modules.registry';

const NoSidebarBrand = () => null;

export const DomainLayout = ({ tree, children }: { tree: Root; children: ReactNode }) => {
  return (
    <DocsLayout
      tree={tree}
      nav={{ enabled: false }}
      slots={{ navTitle: NoSidebarBrand }}
      themeSwitch={{ enabled: false }}
      searchToggle={{ enabled: false }}
      links={[]}
      tabs={docDomains.map((domain) => ({
        title: domain.title,
        description: domain.description,
        url: getDomainHref(domain.id),
      }))}
      sidebar={{
        collapsible: true,
        // pickSidebarTree 已强制领域树展开；保留高 defaultOpenLevel 兜底
        defaultOpenLevel: 99,
      }}
    >
      {children}
    </DocsLayout>
  );
};
