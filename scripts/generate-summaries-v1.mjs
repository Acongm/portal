// Offline only. No provider credentials or HTTP calls in this build path.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createAnalysisHash,
  DEFAULT_PATHS,
  discoverDocuments,
  isMockSummary,
  MAX_SUMMARY_CONTENT_CHARS,
  EXTRACT_VERSION,
  PROMPT_VERSION,
} from './ai-summary-v1.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const registry = read(DEFAULT_PATHS.registryFile);
const snapshot = read(DEFAULT_PATHS.publicFile);
const visible = new Set();
for (const domain of registry.domains.filter((domain) => !domain.hidden)) {
  for (const mod of [...domain.categories.flatMap((c) => c.modules), ...domain.nestedModules]) {
    visible.add(domain.id + '/' + mod.folder);
  }
}

const documents = discoverDocuments({ docsDir: join(root, DEFAULT_PATHS.docsDir), registry });
const counts = new Map();
for (const doc of documents) counts.set(doc.legacyPath, (counts.get(doc.legacyPath) ?? 0) + 1);

const manifest = [];
const model = process.env.AI_MODEL || 'deepseek-v4-flash';
let ready = 0;
for (const doc of documents) {
  const { relPath, legacyPath, sourceHash, normalizedContent, title, classification } = doc;
  if (classification.status !== 'pending' || !visible.has(relPath.split('/').slice(0, 2).join('/')))
    continue;
  const entry = snapshot.files[legacyPath];
  const reuse =
    !process.env.AI_SUMMARY_ENDPOINT?.trim() &&
    counts.get(legacyPath) === 1 &&
    entry?.status === 'success' &&
    entry.sourceHash === sourceHash &&
    entry.analysisHash === createAnalysisHash({ sourceHash, model }) &&
    !entry.reason &&
    !isMockSummary(entry.summary) &&
    Boolean(entry.summary?.summary?.trim());
  if (reuse) ready++;
  manifest.push({
    path: relPath,
    legacyPath,
    title,
    sourceHash,
    reuse,
    content: normalizedContent.slice(0, MAX_SUMMARY_CONTENT_CHARS),
  });
}
if (!manifest.length) throw Error('Empty document manifest');
if (!process.argv.includes('--dry-run')) {
  const file = join(root, 'apps/web/.cache/summary-documents.json');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    JSON.stringify({
      documents: manifest,
      model,
      prompt: PROMPT_VERSION,
      extract: EXTRACT_VERSION,
    }),
  );
}
console.log('[summary-manifest]', { eligible: manifest.length, ready, aiCalls: 0 });

// Keep the legacy lookup usable for knowledge pickers without relabeling stale data as fresh.
if (process.argv.includes('--index') && !process.argv.includes('--dry-run')) {
  const files = {};
  for (const doc of documents) {
    const { legacyPath, sourceHash, classification } = doc;
    if (Object.hasOwn(files, legacyPath)) continue;
    if (classification.status !== 'pending') {
      files[legacyPath] = { sourceHash, ...classification };
      continue;
    }
    const saved = snapshot.files[legacyPath];
    if (
      counts.get(legacyPath) === 1 &&
      saved?.sourceHash === sourceHash &&
      saved.status === 'success' &&
      saved.summary &&
      !isMockSummary(saved.summary)
    ) {
      const { analysisHash, status, summary, processedAt, reason } = saved;
      files[legacyPath] = { sourceHash, analysisHash, status, summary, processedAt, reason };
    } else {
      files[legacyPath] = { sourceHash, status: 'missing' };
    }
  }
  const index = {
    version: 1,
    generatedAt: snapshot.generatedAt,
    analysis: snapshot.analysis,
    files,
  };
  writeFileSync(join(root, DEFAULT_PATHS.publicFile), JSON.stringify(index, null, 2) + '\n');
}
