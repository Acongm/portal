import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { frontmatter } from 'fumadocs-core/content/md/frontmatter';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';

const root = resolve('../../content/docs');
const cache = resolve('.cache');
const read = (file) => readFileSync(file, 'utf8');
const input = JSON.parse(read(join(cache, 'summary-documents.json')));
const summaries = new Map(input.documents.map(({ path, reuse }) => [path, reuse]));

// 与 Next 同源。只把公开元数据和按页加载函数放进目录，不打包服务端摘要清单里的原始正文。
const files = [];
const imports = [];
for (const file of globSync('**/*.{mdx,md,json}', { cwd: root }).sort()) {
  const path = file.replaceAll('\\', '/');
  const raw = read(join(root, file));
  if (path.endsWith('.json')) {
    if (path === 'meta.json' || path.endsWith('/meta.json')) {
      files.push({ type: 'meta', path, data: metaSchema.parse(JSON.parse(raw)) });
    }
    continue;
  }
  const data = pageSchema.parse(frontmatter(raw).data);
  files.push({ type: 'page', path, data: { ...data, reuse: summaries.get(path) } });
  const specifier = relative(cache, join(root, file)).replaceAll('\\', '/');
  imports.push(`${JSON.stringify(path)}: () => import(${JSON.stringify(specifier)})`);
}
mkdirSync(cache, { recursive: true });
writeFileSync(join(cache, 'portal-content.mjs'),
  `export const files = ${JSON.stringify(files)};\nexport const articles = {\n${imports.join(',\n')}\n};\n`);
console.log('Portal MF:', imports.length, 'MDX pages');
