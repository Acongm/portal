import { Suspense, use, useMemo, useState } from 'react';
import { loader, type InferPageType } from 'fumadocs-core/source';
import { articles, files } from 'portal-content';
import { documentSlugs } from '../lib/document-slugs.mjs';
import { DomainLayout } from '@/components/domain-layout';
import { DocumentArticle } from '@/components/document-article';
import { getMDXComponents } from '@/components/mdx';
import { createDocRelativeLink } from '@/components/doc-relative-link';
import { shouldSuppressLeadingH1, withSuppressLeadingH1 } from '@/lib/mdx-page';
import { pickSidebarTree } from '@/lib/sidebar-tree';
import { docsRoute } from '@/lib/shared';
import { DocumentBindings, HeaderBindings } from './header';
import { useBridge, useLocation } from './navigation';
import { ReadingBoundary, ReadingPlaceholder, ReadingPosition, type ReadingProps } from './reading';

const source = loader({ slugs: documentSlugs, baseUrl: docsRoute, source: { files } });
type ArticleProps = ReadingProps & { page: InferPageType<typeof source> };

const Article = ({ page, container, positions, content }: ArticleProps & {
  content: ReturnType<typeof articles[string]>;
}) => {
  const { default: MDX, toc, summaries } = use(content);
  const bridge = useBridge();
  const { active } = useLocation();
  const components = useMemo(() => withSuppressLeadingH1(
    getMDXComponents({ a: createDocRelativeLink(source, page) }),
    shouldSuppressLeadingH1(page.slugs),
  ), [page]);
  return (
    <>
      <DocumentArticle
        path={page.path}
        url={page.url}
        title={page.data.title}
        description={page.data.description}
        toc={toc}
        full={page.data.full}
        reuse={page.data.reuse}
        summaries={summaries}
        assistant={{
          apiBase: bridge.apiBase,
          summariesUrl: new URL('/summaries-v1.json', __webpack_public_path__).href,
          portalContainer: container,
          active,
        }}
      >
        <MDX components={components} />
      </DocumentArticle>
      <ReadingPosition container={container} positions={positions} />
    </>
  );
};

const ArticleLoader = (props: ArticleProps) => {
  // 在 Suspense 上层保存本次分块请求。换文或重试会卸载旧加载器，晚到的响应不会替换新正文。
  const [content] = useState(articles[props.page.path]);
  return (
    <Suspense fallback={<ReadingPlaceholder title={props.page.data.title} />}>
      <Article {...props} content={content} />
    </Suspense>
  );
};

const Documents = ({ container, positions, onRetry }: ReadingProps & { onRetry?: () => void }) => {
  const { localPath, active } = useLocation();
  const pathname = localPath.split(/[?#]/, 1)[0];
  const page = useMemo(() => {
    try {
      return source.getPage(pathname.split('/').slice(2).filter(Boolean).map(decodeURIComponent));
    } catch (error) {
      if (!(error instanceof URIError)) throw error;
    }
  }, [pathname]);
  const tree = useMemo(() => pickSidebarTree(source.getPageTree(), page?.slugs), [page]);
  if (!page?.data.title) return <><HeaderBindings /><p role="alert">404</p></>;
  return (
    <DomainLayout tree={tree} active={active}>
      <DocumentBindings title={page.data.title} />
      <ReadingBoundary key={page.path} path={localPath} onRetry={onRetry} insideLayout>
        <ArticleLoader page={page} container={container} positions={positions} />
      </ReadingBoundary>
    </DomainLayout>
  );
};

export default Documents;
