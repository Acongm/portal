import { use, useLayoutEffect, useMemo } from 'react';
import { loader } from 'fumadocs-core/source';
import { articles, files } from 'portal-content';
import { DomainLayout } from '@/components/domain-layout';
import { DocumentArticle } from '@/components/document-article';
import { getMDXComponents } from '@/components/mdx';
import { createDocRelativeLink } from '@/components/doc-relative-link';
import { shouldSuppressLeadingH1, withSuppressLeadingH1 } from '@/lib/mdx-page';
import { pickSidebarTree } from '@/lib/sidebar-tree';
import { docsRoute } from '@/lib/shared';
import { DocumentBindings, HeaderBindings } from './header';
import { useBridge, useLocation } from './navigation';

const source = loader({ baseUrl: docsRoute, source: { files } });
const chunks = new Map<string, ReturnType<typeof articles[string]>>();

const loadArticle = (path: string) => {
  const cached = chunks.get(path);
  if (cached) return cached;
  const pending = articles[path]().catch((error: unknown) => {
    chunks.delete(path);
    throw error;
  });
  chunks.set(path, pending);
  return pending;
};

const Documents = ({ container }: { container: HTMLElement }) => {
  const bridge = useBridge();
  const { localPath, active } = useLocation();
  const path = localPath.split(/[?#]/, 1)[0];
  const slugs = useMemo(() => path.split('/').slice(2).filter(Boolean).map(decodeURIComponent), [path]);
  const page = source.getPage(slugs);
  const tree = useMemo(() => pickSidebarTree(source.getPageTree(), slugs), [slugs]);

  useLayoutEffect(() => {
    const hash = new URL(localPath, location.href).hash;
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    container.querySelector('#' + CSS.escape(id))?.scrollIntoView();
  }, [container, localPath]);

  if (!page || !page.data.title) return <><HeaderBindings /><p role="alert">404</p></>;
  const { default: MDX, toc } = use(loadArticle(page.path));
  const components = withSuppressLeadingH1(
    getMDXComponents({ a: createDocRelativeLink(source, page) }),
    shouldSuppressLeadingH1(slugs),
  );
  return (
    <DomainLayout tree={tree}>
      <DocumentBindings title={page.data.title} />
      <DocumentArticle
        path={page.path}
        url={page.url}
        title={page.data.title}
        description={page.data.description}
        toc={toc}
        full={page.data.full}
        reuse={page.data.reuse}
        assistant={{
          apiBase: bridge.apiBase,
          summariesUrl: new URL('/summaries-v1.json', __webpack_public_path__).href,
          portalContainer: container,
          active,
        }}
      >
        <MDX components={components} />
      </DocumentArticle>
    </DomainLayout>
  );
};

export default Documents;
