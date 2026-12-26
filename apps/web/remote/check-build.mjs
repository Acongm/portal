import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const pages = loader({ baseUrl: '/docs', source: { files } }).getPages();
assert.deepEqual(pages.map(({ url }) => decodeURI(url)).sort(), prerendered.sort());
assert.deepEqual(pages.map(({ path }) => path).sort(), Object.keys(articles).sort());
console.log(`Portal MF: ${pages.length} article URLs match the standalone build`);
