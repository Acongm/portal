export const SUMMARY_SYSTEM_PROMPT = `你是一个技术文档分析专家。请对技术文档进行全面的内容提炼和分析。

输出要求：
1. 返回 JSON 格式
2. summary: 详细摘要（150-200字），包含核心概念、关键特性和应用场景
3. keyPoints: 3-5个核心要点，每个要点简洁明了
4. keywords: 3-5个关键技术词
5. techStack: 相关技术栈（如：React、TypeScript、Node.js等）
6. difficulty: 难度等级（入门/进阶/高级）
7. contentType: 内容类型（概念/实践/原理/工具）

返回格式示例：
{
  "summary": "React 16 引入了革命性的 Fiber 架构...",
  "keyPoints": ["要点1", "要点2", "要点3"],
  "keywords": ["React", "Fiber", "Hooks"],
  "techStack": ["React", "JavaScript"],
  "difficulty": "进阶",
  "contentType": "原理 + 实践"
}`;

function extractJsonString(raw) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (fenced) return fenced[1].trim();
  const objectMatch = trimmed.match(/\{[\s\S]*\}/);
  if (objectMatch) return objectMatch[0];
  return trimmed;
}

export function parseSummaryResponse(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('Empty AI summary response.');
  }

  const parsed = JSON.parse(extractJsonString(raw));
  if (
    typeof parsed?.summary !== 'string' ||
    !parsed.summary.trim() ||
    parsed.summary.trim().startsWith('Mock 摘要') ||
    /^[{\[]/.test(parsed.summary.trim())
  ) {
    throw new Error('Missing summary field in AI response.');
  }

  const toArray = (value) =>
    Array.isArray(value)
      ? value
          .filter((item) => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

  return {
    summary: parsed.summary.trim(),
    keyPoints: toArray(parsed.keyPoints),
    keywords: toArray(parsed.keywords),
    techStack: toArray(parsed.techStack),
    difficulty: typeof parsed.difficulty === 'string' ? parsed.difficulty : '未分级',
    contentType: typeof parsed.contentType === 'string' ? parsed.contentType : '综合',
  };
}

// Only server-owned settings and approved document content enter the provider.
export async function generateDocumentSummary(doc, settings) {
  const { model, baseUrl, endpoint, apiKey, serviceId, serviceKey } = settings;
  const headers = new Headers({ 'content-type': 'application/json' });
  let url;
  let payload;
  if (endpoint) {
    url = new URL(endpoint);
    if (
      url.origin !== 'https://api.acongm.com' ||
      url.pathname !== '/api/ai/summary' ||
      !serviceId ||
      !serviceKey
    ) {
      throw Error('Summary service unavailable');
    }
    headers.set('x-service-id', serviceId);
    headers.set('x-service-key', serviceKey);
    headers.set('x-call-source', 'portal:doc-summary');
    headers.set('x-request-id', crypto.randomUUID());
    payload = { title: doc.title, content: doc.content, path: doc.legacyPath };
  } else {
    url = new URL(baseUrl.replace(/\/+$/, '') + '/chat/completions');
    if (!apiKey || url.protocol !== 'https:') throw Error('Summary provider unavailable');
    headers.set('authorization', 'Bearer ' + apiKey);
    payload = {
      model,
      messages: [
        { role: 'system', content: SUMMARY_SYSTEM_PROMPT },
        {
          role: 'user',
          content:
            '文档标题：' + doc.title + '\n文档路径：' + doc.legacyPath + '\n\n' + doc.content,
        },
      ],
      max_tokens: 2048,
      response_format: { type: 'json_object' },
    };
  }
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw Error('Summary upstream ' + response.status);
  const result = await response.json();
  return parseSummaryResponse(
    endpoint ? JSON.stringify(result) : result?.choices?.[0]?.message?.content,
  );
}
