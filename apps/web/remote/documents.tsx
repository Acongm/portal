import { documentSlugs } from '../lib/document-slugs.mjs';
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

const source = loader({ slugs: documentSlugs, baseUrl: docsRoute, source: { files } });

const Missing = () => <><HeaderBindings /><p role="alert">404</p></>;

export const loadDocument = async (pathname: string) => {
  const slugs = pathname.split('/').slice(2).filter(Boolean).map(decodeURIComponent);
  const page = source.getPage(slugs);
  if (!page?.data.title) return { default: Missing };
  const title = page.data.title;
  const tree = pickSidebarTree(source.getPageTree(), slugs);
  const { default: MDX, toc, summaries } = await articles[page.path]();
  const components = withSuppressLeadingH1(
    getMDXComponents({ a: createDocRelativeLink(source, page) }),
    shouldSuppressLeadingH1(slugs),
  );
  const Document = ({ container }: { container: HTMLElement }) => {
    const bridge = useBridge();
    const { active } = useLocation();
    return (
      <DomainLayout tree={tree}>
        <DocumentBindings title={title} />
        <DocumentArticle
          path={page.path}
          url={page.url}
          title={title}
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
      </DomainLayout>
    );
  };
  return { default: Document };
};
