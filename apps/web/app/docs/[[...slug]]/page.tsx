import { buildSummaryCardContent, findSummaryV1ByPath } from '@acongm-peng/agent-session-sdk';
import summaries from '@/public/summaries-v1.json';
import { DocChatEmbed } from '@/components/doc-chat-embed';
import { filePathToLegacyPagePath } from '@/lib/summary-path.mjs';
import { getDocModulesRegistry } from '@/lib/modules.registry';
import { getPageImageUrl, source } from '@/lib/source';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { notFound } from 'next/navigation';
import { getMDXComponents } from '@/components/mdx';
import { createDocRelativeLink } from '@/components/doc-relative-link';
import { shouldSuppressLeadingH1, withSuppressLeadingH1 } from '@/lib/mdx-page';
import type { Metadata } from 'next';

export default async function Page(props: PageProps<'/docs/[[...slug]]'>) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const MDX = page.data.body;
  const pagePath =
    '/' + page.path.replace(/(^|\/)index\.mdx?$/i, '$1README.md').replace(/\.mdx$/i, '.md');
  const summaryPath = filePathToLegacyPagePath(page.path, getDocModulesRegistry());
  const suppressH1 = shouldSuppressLeadingH1(params.slug);
  const mdxComponents = withSuppressLeadingH1(
    getMDXComponents({
      a: createDocRelativeLink(source, page),
    }),
    suppressH1,
  );

  return (
    <>
      <DocsPage toc={page.data.toc} full={page.data.full}>
        <DocsTitle>{page.data.title}</DocsTitle>
        {page.data.description ? (
          <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
        ) : null}
        <DocsBody>
          <MDX components={mdxComponents} />
        </DocsBody>
      </DocsPage>
      <DocChatEmbed
        key={pagePath}
        pagePath={pagePath}
        summaryPath={summaryPath}
        initialMessages={[{
          id: 'summary-' + summaryPath,
          role: 'assistant',
          content: buildSummaryCardContent(findSummaryV1ByPath(summaries, summaryPath)),
          isSummary: true,
        }]}
        pathname={page.url}
        title={page.data.title}
      />
    </>
  );
}

export async function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(
  props: PageProps<'/docs/[[...slug]]'>,
): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  return {
    title: page.data.title,
    description: page.data.description,
    openGraph: {
      images: getPageImageUrl(page).url,
    },
  };
}
