import { source } from '@/lib/source';
import { DomainLayout } from '@/components/domain-layout';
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

  return <DomainLayout tree={tree}>{children}</DomainLayout>;
}
