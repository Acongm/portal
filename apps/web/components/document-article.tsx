import type { ReactNode } from 'react';
import type { TOCItemType } from 'fumadocs-core/toc';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { buildSummaryCardContent, findSummaryV1ByPath } from '@acongm-peng/chat-sdk/summary';
import type { SummariesV1Snapshot } from '@acongm-peng/kb-types';
import { DocChatEmbed } from './doc-chat-embed';
import { filePathToLegacyPagePath } from '@/lib/summary-path.mjs';
import { getDocModulesRegistry } from '@/lib/modules.registry';

type ArticleProps = {
  path: string;
  url: string;
  title: string;
  description?: string;
  full?: boolean;
  toc: TOCItemType[];
  /** 未进入摘要清单的文档不请求生成。 */
  reuse: boolean | undefined;
  summaries?: SummariesV1Snapshot;
  assistant?: { apiBase: string; summariesUrl: string; portalContainer: HTMLElement; active: boolean };
  children: ReactNode;
};

export const DocumentArticle = ({
  path, url, title, description, full, toc, reuse, summaries, children, assistant,
}: ArticleProps) => {
  const pagePath = '/' + path.replace(/(^|\/)index\.mdx?$/i, '$1README.md').replace(/\.mdx$/i, '.md');
  const summaryPath = filePathToLegacyPagePath(path, getDocModulesRegistry());
  const snapshot = findSummaryV1ByPath(summaries, summaryPath);
  const card = reuse || (reuse === undefined && (snapshot.status === 'short' || snapshot.status === 'excluded'))
    ? buildSummaryCardContent(snapshot)
    : undefined;
  return (
    <>
      <DocsPage
        toc={toc}
        full={full}
        className="max-md:gap-3 max-md:px-3 max-md:py-3"
        breadcrumb={{ className: 'max-md:hidden' }}
        footer={{ className: 'max-md:mr-14 max-md:gap-1 max-md:[&>a]:border-0 max-md:[&>a]:px-0 max-md:[&>a]:py-2 md:max-xl:mr-30' }}
      >
        <DocsTitle>{title}</DocsTitle>
        {description ? <DocsDescription className="mb-0">{description}</DocsDescription> : null}
        <DocsBody>{children}</DocsBody>
      </DocsPage>
      <DocChatEmbed
        key={path}
        pagePath={pagePath}
        summaryPath={summaryPath}
        requestPath={reuse !== undefined && !card ? path : undefined}
        initialMessages={card ? [{
          id: 'summary-' + summaryPath,
          role: 'assistant',
          content: card,
          isSummary: true,
        }] : []}
        pathname={url}
        title={title}
        {...assistant}
      />
    </>
  );
};
