import { source } from '@/lib/source';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { NoSidebarBrand } from '@/components/platform-bar';
import { docDomains, getDomainHref } from '@/lib/modules.registry';
import { pickSidebarTree } from '@/lib/sidebar-tree';
import '@acongm-peng/assistant-ui-theme/assistant-ui.css';
import '@acongm-peng/chat-ui/styles.css';
import '@acongm-peng/chat-ui/fumadocs.css';

/**
 * 放在 [[...slug]] 以便按路由选取领域级 sidebar tree。
 * 领域首页与模块深页共用同一棵领域树（如 /docs/engineering 与 webpack 深页一致）。
 */
export default async function DocsSlugLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  const fullTree = source.getPageTree();
  const tree = pickSidebarTree(fullTree, slug);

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
}
