import { DocumentArticle } from '@/components/document-article';
import manifest from '@/.cache/summary-documents.json';
import summaries from '@/public/summaries-v1.json';
import { DocumentHeader } from '@/components/platform-bar';
import { getPageImageUrl, source } from '@/lib/source';
import { notFound } from 'next/navigation';
import { getMDXComponents } from '@/components/mdx';
import { createDocRelativeLink } from '@/components/doc-relative-link';
import { shouldSuppressLeadingH1, withSuppressLeadingH1 } from '@/lib/mdx-page';
import type { Metadata } from 'next';

const documents = new Map(manifest.documents.map((doc) => [doc.path, doc]));

export default async function Page(props: PageProps<'/docs/[[...slug]]'>) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const MDX = page.data.body;
  const suppressH1 = shouldSuppressLeadingH1(params.slug);
  const mdxComponents = withSuppressLeadingH1(
    getMDXComponents({
      a: createDocRelativeLink(source, page),
    }),
    suppressH1,
  );

  return (
    <>
      <DocumentHeader title={page.data.title} />
      <DocumentArticle
        path={page.path}
        url={page.url}
        title={page.data.title}
        description={page.data.description}
        toc={page.data.toc}
        full={page.data.full}
        reuse={documents.get(page.path)?.reuse}
        summaries={summaries}
      >
        <MDX components={mdxComponents} />
      </DocumentArticle>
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
