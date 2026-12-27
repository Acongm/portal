import { documentSlugs } from '../lib/document-slugs.mjs';
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { loader } from 'fumadocs-core/source';
import { files, articles } from '../.cache/portal-content.mjs';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const manifest = read('public/mf/mf-manifest.json');
assert.equal(manifest.name, 'portal');
assert.equal(manifest.exposes[0].name, 'Module');
assert.equal(manifest.metaData.publicPath, 'auto');
assert.deepEqual(manifest.shared, []);

const prerendered = Object.keys(read('.next/prerender-manifest.json').routes)
  .filter((path) => /^\/docs(?:\/|$)/.test(path))
  .map(decodeURI);
const pages = loader({ slugs: documentSlugs, baseUrl: '/docs', source: { files } }).getPages();
for (const [file, suffix] of [['index', ''], ['entry', '/INDEX']]) {
  const page = pages.find(({ path }) => path === `career/interview-prep/${file}.mdx`);
  assert.equal(page?.url, `/docs/career/interview-prep${suffix}`);
}
assert.deepEqual(pages.map(({ url }) => decodeURI(url)).sort(), prerendered.sort());
assert.deepEqual(pages.map(({ path }) => path).sort(), Object.keys(articles).sort());
console.log(`Portal MF: ${pages.length} article URLs match the standalone build`);

// 仅检查是否请求 summaries-v1.json 会遗漏被编译进公共脚本的整份快照。
const expected = new Set(read('.cache/summary-documents.json').documents
  .filter(({ reuse }) => reuse)
  .map(({ sourceHash }) => sourceHash));
const found = new Set();
for (const file of globSync('public/mf/**/*.js')) {
  const code = readFileSync(file, 'utf8');
  const matches = [...expected].filter((hash) => code.includes(hash));
  assert.ok(matches.length <= 1, `${file} includes ${matches.length} article summaries`);
  for (const hash of matches) found.add(hash);
}
assert.deepEqual(found, expected);
console.log(`Portal MF: ${found.size} cached summaries isolated by article`);
