import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSummaryReader } from '../apps/web/lib/summary-cache.mjs';
import { generateDocumentSummary } from '../apps/web/lib/summary-provider.mjs';
import { buildModuleIndex, filePathToLegacyPagePath } from './ai-summary-v1.mjs';

const doc = { title: 'CSS', legacyPath: '/css/scss.md', content: 'article body' };
const settings = { model: 'test', apiKey: 'local-test', baseUrl: 'https://test.invalid/v1' };

test('offline manifest scan uses no network or snapshot writes, even with credentials', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected HTTP call'));
  const snapshot = new URL('../apps/web/public/summaries-v1.json', import.meta.url);
  const before = readFileSync(snapshot, 'utf8');
  const argv = process.argv;
  const env = process.env;
  try {
    process.argv = [...argv, '--dry-run', '--index'];
    process.env = { ...env, AI_API_KEY: settings.apiKey };
    await import('./generate-summaries-v1.mjs');
  } finally {
    process.argv = argv;
    process.env = env;
  }
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(readFileSync(snapshot, 'utf8'), before);
  const registry = JSON.parse(
    readFileSync(new URL('../apps/web/config/doc-modules.json', import.meta.url)),
  );
  const index = buildModuleIndex(JSON.parse(before), registry);
  assert.ok(index._meta.moduleCount > 0);
  assert.doesNotMatch(JSON.stringify(index), /"summary":"undefined"/);
});

test('concurrent readers share one request, failed generations cool down and recover', async () => {
  let now = 0;
  let calls = 0;
  const read = createSummaryReader(
    async () => {
      if (++calls === 1) throw Error('upstream unavailable');
      return { summary: 'ok' };
    },
    () => now,
  );
  const pair = await Promise.allSettled([read('doc', doc), read('doc', doc)]);
  assert.deepEqual(
    pair.map((result) => result.status),
    ['rejected', 'rejected'],
  );
  assert.equal(calls, 1);
  now = 59999;
  assert.equal(await read('doc', doc), null);
  assert.equal(calls, 1);
  now = 60000;
  assert.deepEqual(await read('doc', doc), { summary: 'ok' });
  assert.equal(calls, 2);
});

test('six concurrent documents permit coalescing but defer additional generations', async () => {
  const pending = Promise.withResolvers();
  const read = createSummaryReader(() => pending.promise);
  const requests = Array.from({ length: 6 }, (_, i) => read(String(i), doc));
  requests.push(read('0', doc));
  assert.equal(await read('extra', doc), null);
  pending.resolve('ok');
  assert.deepEqual(await Promise.all(requests), Array(7).fill('ok'));
  assert.equal(await read('extra', doc), 'ok');
});

test('only approved credentials and input reach the configured summary service', async (t) => {
  const endpoint = 'https://api.acongm.com/api/ai/summary';
  const service = { ...settings, endpoint, serviceId: 'portal', serviceKey: 'test-key' };
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.href, endpoint);
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.get('x-service-key'), service.serviceKey);
    assert.equal(init.headers.has('authorization'), false);
    assert.deepEqual(JSON.parse(init.body), {
      path: doc.legacyPath,
      content: doc.content,
      title: doc.title,
    });
    return Response.json({ summary: '正文摘要', keywords: [null, ' CSS '] });
  });
  await assert.rejects(
    generateDocumentSummary(doc, { ...service, endpoint: 'https://test.invalid' }),
  );
  await assert.rejects(generateDocumentSummary(doc, { ...service, serviceKey: undefined }));
  assert.equal(fetch.mock.callCount(), 0);
  const result = await generateDocumentSummary(doc, service);
  assert.equal(result.summary, '正文摘要');
  assert.deepEqual(result.keywords, ['CSS']);
});

test('provider rejects failures and mock output before populating the success cache', async (t) => {
  const responses = [
    new Response(null, { status: 500 }),
    Response.json({ choices: [] }),
    ...['not-json', '{"summary":""}', '{"summary":"Mock 摘要（test）"}', '{"summary":"OK"}'].map(
      (content) => Response.json({ choices: [{ message: { content } }] }),
    ),
  ];
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.href, settings.baseUrl + '/chat/completions');
    assert.equal(init.headers.get('authorization'), 'Bearer ' + settings.apiKey);
    assert.equal(init.cache, 'no-store');
    return responses.shift();
  });
  await assert.rejects(generateDocumentSummary(doc, { ...settings, apiKey: '' }));
  assert.equal(fetch.mock.callCount(), 0);
  for (let index = 0; index < 5; index++)
    await assert.rejects(generateDocumentSummary(doc, settings));
  assert.equal((await generateDocumentSummary(doc, settings)).summary, 'OK');
});

test('面试准备的总纲和入口使用不同摘要键，索引页不会成为普通搜索结果', () => {
  const registry = { domains: [{ nestedModules: [{ folder: 'interview-prep' }] }] };
  const key = name => filePathToLegacyPagePath('career/interview-prep/' + name + '.mdx', registry);
  assert.equal(key('index'), '/interview-prep/README.md');
  assert.equal(key('entry'), '/interview-prep/INDEX.md');
  const files = Object.fromEntries(['index', 'entry', 'BLINDSPOTS'].map(name => [key(name), { status: 'missing' }]));
  const index = buildModuleIndex({ files }, registry);
  assert.deepEqual(index.modules['interview-prep'].files.map(row => row.path), [key('BLINDSPOTS')]);
});
