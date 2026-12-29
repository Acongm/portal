declare module 'portal-content' {
  import type { VirtualFile, PageData, MetaData } from 'fumadocs-core/source';
  import type { TOCItemType } from 'fumadocs-core/toc';
  import type { SummariesV1Snapshot } from '@acongm-peng/kb-types';
  import type { MDXContent } from 'mdx/types';
  export const files: VirtualFile<{
    pageData: PageData & { title: string; full?: boolean; reuse?: boolean };
    metaData: MetaData;
  }>[];
  export const articles: Record<string, () => Promise<{
    default: MDXContent;
    toc: TOCItemType[];
    summaries?: SummariesV1Snapshot;
  }>>;
}

declare const __webpack_public_path__: string;
