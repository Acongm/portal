/**
 * summaries-v1 构建期快照核心逻辑（从 VuePress tools/ai-summary-v1.mjs 迁移至 Fumadocs portal）
 */
import { filePathToLegacyPagePath } from '../apps/web/lib/summary-path.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export const SNAPSHOT_VERSION = 1;
export const PROMPT_VERSION = 'summary-v1';
export const EXTRACT_VERSION = 'markdown-v1';
export const MIN_ANALYZABLE_CHARS = 120;
export const MAX_SUMMARY_CONTENT_CHARS = 12000;

export const DEFAULT_PATHS = {
  cacheFile: '.cache/ai-summaries-v1.json',
  publicFile: 'apps/web/public/summaries-v1.json',
  moduleIndexFile: 'apps/web/public/module-index.json',
  docsDir: 'content/docs',
  registryFile: 'apps/web/config/doc-modules.json',
};

function sha256Hex(input) {
  return `sha256:${createHash('sha256').update(input).digest('hex')}`;
}

export function createAnalysisHash({
  sourceHash,
  model,
  promptVersion = PROMPT_VERSION,
  extractVersion = EXTRACT_VERSION,
}) {
  return sha256Hex(
    `${sourceHash}|${model}|${promptVersion}|${extractVersion}`,
  );
}

export function stripFrontmatter(raw) {
  if (!raw.startsWith('---')) return raw;
  const end = raw.indexOf('\n---', 3);
  if (end === -1) return raw;
  return raw.slice(end + 4).replace(/^\s+/, '');
}

export function extractFrontmatterTitle(raw) {
  if (!raw.startsWith('---')) return '';
  const end = raw.indexOf('\n---', 3);
  if (end === -1) return '';
  const fm = raw.slice(3, end);
  const match = fm.match(/^title:\s*(?:"([^"]+)"|'([^']+)'|(.+))\s*$/m);
  return (match?.[1] || match?.[2] || match?.[3] || '').trim();
}

export function normalizeMarkdown(raw) {
  let text = stripFrontmatter(raw);
  text = text.replace(/\r\n/g, '\n');
  text = text.replace(/<!--[\s\S]*?-->/g, '');
  text = text
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n');
  text = text.replace(/\n{3,}/g, '\n\n');
  return text.trim();
}

export function computeSourceHash(normalizedContent) {
  return sha256Hex(normalizedContent);
}

export { filePathToLegacyPagePath };

function hiddenDomainIds(registry) {
  return new Set(
    (registry.domains ?? [])
      .filter((domain) => domain.hidden)
      .map((domain) => domain.id),
  );
}

function classifyDocument({ relPath, normalizedContent, registry }) {
  const parts = relPath.split('/');
  const domainId = parts[0];
  const hidden = hiddenDomainIds(registry);

  if (hidden.has(domainId)) {
    return { status: 'excluded', reason: 'hidden-domain' };
  }

  if (parts.length === 2 && /^index\.mdx?$/i.test(parts[1])) {
    return { status: 'excluded', reason: 'section-index' };
  }

  if (normalizedContent.length < MIN_ANALYZABLE_CHARS) {
    return { status: 'short', reason: 'content-too-short' };
  }

  return { status: 'pending' };
}

export function discoverDocuments({
  docsDir = DEFAULT_PATHS.docsDir,
  registry,
}) {
  const documents = [];

  function walk(dir) {
    for (const name of readdirSync(dir)) {
      const fullPath = join(dir, name);
      if (statSync(fullPath).isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!/\.(md|mdx)$/i.test(name)) continue;

      const relPath = relative(docsDir, fullPath).split(/[/\\]/).join('/');
      const legacyPath = filePathToLegacyPagePath(relPath, registry);

      const raw = readFileSync(fullPath, 'utf8');
      const frontmatter = raw.match(/^---[\r\n]+([\s\S]*?)\n---/)?.[1];
      if (frontmatter && /^draft:\s*true\s*$/mi.test(frontmatter)) continue;
      const normalizedContent = normalizeMarkdown(raw);
      const title = extractFrontmatterTitle(raw) || legacyPath;
      const classification = classifyDocument({
        relPath,
        normalizedContent,
        registry,
      });

      documents.push({
        relPath,
        legacyPath,
        title,
        normalizedContent,
        sourceHash: computeSourceHash(normalizedContent),
        classification,
      });
    }
  }

  walk(docsDir);
  return documents.sort((a, b) => a.legacyPath.localeCompare(b.legacyPath));
}

export function isMockSummary(summary) {
  const text =
    typeof summary === 'object' && summary !== null
      ? summary.summary
      : String(summary || '');
  return typeof text === 'string' && text.startsWith('Mock 摘要');
}

export function buildModuleIndex(snapshot, registry) {
  const modules = {};
  const moduleDescriptions = new Map();

  for (const domain of registry.domains ?? []) {
    if (domain.hidden) continue;
    for (const category of domain.categories ?? []) {
      for (const mod of category.modules ?? []) {
        moduleDescriptions.set(mod.folder, mod.description ?? '');
      }
    }
    for (const mod of domain.nestedModules ?? []) {
      moduleDescriptions.set(mod.folder, mod.description ?? '');
    }
  }

  for (const [pagePath, entry] of Object.entries(snapshot.files ?? {})) {
    if (!['success', 'short', 'missing', 'error'].includes(entry.status)) continue;
    const segments = pagePath.replace(/^\//, '').split('/');
    const moduleKey = segments[0];
    if (!moduleKey || !moduleDescriptions.has(moduleKey)) continue;
    const slug = segments.slice(1).join('/');
    if (!slug || /^(readme|index)$/i.test(slug.replace(/\.md$/i, ''))) continue;

    if (!modules[moduleKey]) {
      modules[moduleKey] = {
        sidebarKey: `/${moduleKey}/`,
        description: moduleDescriptions.get(moduleKey) ?? '',
        files: [],
      };
    }

    const title =
      slug.replace(/\.md$/i, '').split('/').pop() || moduleKey;
    const summaryData =
      typeof entry.summary === 'object' && entry.summary
        ? entry.summary
        : { summary: entry.summary };

    modules[moduleKey].files.push({
      path: pagePath,
      title,
      summary: summaryData.summary,
      keywords: summaryData.keywords,
    });
  }

  for (const module of Object.values(modules)) {
    module.files.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
  }

  return {
    _meta: {
      generatedAt: snapshot.generatedAt,
      moduleCount: Object.keys(modules).length,
    },
    modules,
  };
}
