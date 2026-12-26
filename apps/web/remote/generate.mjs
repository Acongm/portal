import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { frontmatter } from 'fumadocs-core/content/md/frontmatter';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { filePathToLegacyPagePath } from '../lib/summary-path.mjs';

const root = resolve('../../content/docs');
const cache = resolve('.cache');
const read = (file) => readFileSync(file, 'utf8');
const input = JSON.parse(read(join(cache, 'summary-documents.json')));
const summaries = new Map(input.documents.map(({ path, reuse }) => [path, reuse]));
const registry = JSON.parse(read('config/doc-modules.json'));
const snapshot = JSON.parse(read('public/summaries-v1.json'));
const files = [];
const imports = [];
mkdirSync(cache, { recursive: true });

/**
 * __CUSTOM__TAG__
 * @purpose 将当前文档可复用的摘要和 MDX 打进同一个按页加载的模块。
 * @reason 联邦入口在浏览器渲染，直接导入公开索引会让每篇文章下载全部摘要。
 */
const articleModule = (path, reuse) => {
  const source = relative(cache, join(root, path)).replaceAll('\\', '/');
  if (reuse === false) return source;
  const key = filePathToLegacyPagePath(path, registry);
  const entry = snapshot.files[key];
  if (!entry || (!reuse && entry.status === 'success')) return source;
  const current = { version: snapshot.version, files: { [key]: entry } };
  const module = `portal-article-${imports.length}.mjs`;
  writeFileSync(join(cache, module),
    `export { default, toc } from ${JSON.stringify(source)};\nexport const summaries = ${JSON.stringify(current)};\n`);
  return './' + module;
};

// 与 Next 同源。只把公开元数据和按页加载函数放进目录，不打包服务端摘要清单里的原始正文。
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
  const reuse = summaries.get(path);
  files.push({ type: 'page', path, data: { ...data, reuse } });
  const specifier = articleModule(path, reuse);
  imports.push(`${JSON.stringify(path)}: () => import(${JSON.stringify(specifier)})`);
}
writeFileSync(join(cache, 'portal-content.mjs'),
  `export const files = ${JSON.stringify(files)};\nexport const articles = {\n${imports.join(',\n')}\n};\n`);
console.log('Portal MF:', imports.length, 'MDX pages');
