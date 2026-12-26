import { unstable_cache } from 'next/cache';
import { createHash } from 'node:crypto';
import manifest from '@/.cache/summary-documents.json';
import snapshot from '@/public/summaries-v1.json';
import { createSummaryReader } from '@/lib/summary-cache.mjs';
import { generateDocumentSummary } from '@/lib/summary-provider.mjs';
import { findSummaryV1ByPath } from '@acongm-peng/chat-sdk/summary';

export const runtime = 'nodejs';
export const maxDuration = 35;

type Document = (typeof manifest.documents)[number];
const documents = new Map(manifest.documents.map((doc) => [doc.path, doc]));
const settings = {
  model: process.env.AI_MODEL || manifest.model,
  endpoint: process.env.AI_SUMMARY_ENDPOINT?.trim(),
  baseUrl: process.env.AI_BASE_URL || 'https://api.openai.com/v1',
  apiKey: process.env.AI_API_KEY,
  serviceId: process.env.PORTAL_SERVICE_ID,
  serviceKey: process.env.PORTAL_SERVICE_KEY,
};
const readSummary = createSummaryReader((key: string, doc: Document) =>
  unstable_cache(async () => generateDocumentSummary(doc, settings), ['doc-summary', key], {
    revalidate: false,
  })(),
);

const MAX_REQUEST_BYTES = 2048;

async function readInput(request: Request): Promise<unknown> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site')
    return new Response(null, { status: 403 });
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return new Response(null, { status: 415 });
  }
  if (Number(request.headers.get('content-length')) > MAX_REQUEST_BYTES)
    return new Response(null, { status: 413 });
  const body = await readInput(request);
  if (body instanceof Response) return body;
  if (
    !body ||
    typeof body !== 'object' ||
    !('path' in body) ||
    typeof body.path !== 'string' ||
    Object.keys(body).length !== 1
  ) {
    return new Response(null, { status: 400 });
  }
  const doc = documents.get(body.path);
  if (!doc) return new Response(null, { status: 404 });
  const key = createHash('sha256')
    .update(
      JSON.stringify([
        doc.path,
        doc.legacyPath,
        doc.title,
        doc.sourceHash,
        settings.model,
        settings.endpoint || settings.baseUrl,
        manifest.prompt,
        manifest.extract,
      ]),
    )
    .digest('hex');
  const headers = { 'cache-control': 'private, no-store' };
  if (doc.reuse && settings.model === manifest.model && !settings.endpoint) {
    const seed = findSummaryV1ByPath(snapshot, doc.legacyPath).summary;
    if (seed) return Response.json(seed, { headers });
  }
  try {
    const result = await readSummary(key, doc);
    if (result) return Response.json(result, { headers });
    return new Response(null, { status: 429, headers: { ...headers, 'retry-after': '60' } });
  } catch {
    console.error('Document summary unavailable', key);
    return new Response(null, { status: 503, headers: { ...headers, 'retry-after': '60' } });
  }
}
