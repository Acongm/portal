import {
  moduleFolderFromLegacyPath as catalogModuleFolder,
} from '@acongm-peng/kb-catalog';
import { getDocModulesRegistry } from '@/lib/modules.registry';

export function moduleKeyFromLegacyPath(pagePath: string): string {
  const segments = pagePath.replace(/^\//, '').split('/').filter(Boolean);
  return segments[0] || '';
}

/** legacy pagePath → chat 站 moduleKey（doc-modules folder）与文章 slug */
export function moduleFolderFromLegacyPath(pagePath: string): {
  folder: string;
  slugParts: string[];
} {
  return catalogModuleFolder(getDocModulesRegistry(), pagePath);
}

const MAX_ARTICLE_CHARS = 8000;

export function extractDocPageContent(container?: HTMLElement): string {
  if (typeof document === 'undefined') return '';
  const selectors = [
    '#nd-page article',
    '#nd-page .prose',
    '#nd-page',
    'article',
  ];
  for (const selector of selectors) {
    const element = (container ?? document).querySelector(selector);
    if (element?.textContent) {
      const normalized = element.textContent.replace(/\s+/g, ' ').trim();
      if (normalized.length <= MAX_ARTICLE_CHARS) return normalized;
      return `${normalized.slice(0, MAX_ARTICLE_CHARS)}…`;
    }
  }
  return '';
}
