import { expect, test } from '@playwright/test';

import { seedPortalSession, verifyPortalLogout } from './fixtures/portal-session';

test('isolated Supabase logout returns the standalone portal to guest mode', async ({ page, baseURL, request }) => {
  const auth = process.env.L5_SUPABASE_URL;
  const key = process.env.L5_SUPABASE_KEY;
  test.skip(!auth && !process.env.CI, 'Requires the isolated Supabase stack');
  if (!auth || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(auth) || !key) {
    throw new Error('Expected a local Supabase service');
  }
  const signup = await request.post(auth + '/auth/v1/signup', {
    headers: { apikey: key },
    data: { email: 'portal-' + crypto.randomUUID() + '@example.com', password: 'Test-' + crypto.randomUUID() },
  });
  expect(signup.ok()).toBe(true);
  await seedPortalSession(page, baseURL!, auth, await signup.json());
  await verifyPortalLogout(page, auth);
});

test('guest starts a durable chat via Next, Nest and Supabase', async ({ page }) => {
  test.skip(
    !process.env.L5_SUPABASE_URL && !process.env.CI,
    'Requires the isolated Supabase stack',
  );
  expect(process.env.L5_SUPABASE_URL).toMatch(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  const guestSignups: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/auth/v1/signup') && request.method() === 'POST')
      guestSignups.push(request.url());
  });
  await page.goto('/docs/core');
  const open = () => page.getByRole('button', { name: /AI 阅读助手|AI 助手/ }).click();
  await open();
  const composer = page.locator('.acongm-gpt-composer__input');
  await expect(composer).toBeEnabled({ timeout: 30000 });
  await expect(page.getByRole('button', { name: '登录', exact: true }).first()).toBeVisible({
    timeout: 15000,
  });
  expect(guestSignups).toHaveLength(0);
  const turns = ['L5 ' + crypto.randomUUID(), 'Follow-up ' + crypto.randomUUID()];
  const answers = page
    .locator('.acongm-gpt-msg.is-assistant')
    .filter({ hasText: 'Mock response:' });
  // Chromium may release the SSE body when the SDK closes the reader at done.
  // Capture the real upstream response before passing it unchanged to the UI.
  const streams: string[] = [];
  await page.route('**/messages/stream', async (route) => {
    const upstream = await route.fetch();
    streams.push(await upstream.text());
    await route.fulfill({ response: upstream });
  });
  let threadUrl: string | undefined;
  for (const [index, prompt] of turns.entries()) {
    const stream = page.waitForResponse((r) => r.url().endsWith('/messages/stream'));
    const model = page.getByRole('combobox', { name: 'DeepSeek 模型' });
    await expect(model).toHaveText('DeepSeek Flash');
    if (index === 1) {
      await model.click();
      await page.getByRole('option', { name: 'DeepSeek Pro · 思考' }).click();
    }
    await composer.fill(prompt);
    await page.getByTitle('发送').click();
    const response = await stream;
    expect(response.status()).toBe(201);
    const body: unknown = response.request().postDataJSON();
    if (index === 0) {
      expect(body).not.toHaveProperty('model');
      expect(body).not.toHaveProperty('parentMessageId');
      threadUrl = response.url();
    } else {
      expect(body).toHaveProperty('model', 'deepseek-v4-pro');
      expect(response.url()).toBe(threadUrl);
      expect(body).toHaveProperty('parentMessageId', expect.stringMatching(/\S/));
    }
    expect(streams).toHaveLength(index + 1);
    const events = streams[index];
    if (index === 0) expect(events).not.toContain('event: thinking');
    else expect(events).toContain('event: thinking');
    expect(events).toContain('event: persisted');
    expect(events).toContain('event: done');
    expect(events).not.toContain('event: error');
    await expect(answers).toHaveCount(index + 1);
    await expect(answers.last()).toBeVisible();
    await page.reload();
    await open();
    await expect(composer).toBeEnabled({ timeout: 30000 });
    await expect(page.locator('.acongm-gpt-msg.is-user')).toContainText(turns.slice(0, index + 1));
    await expect(answers).toHaveCount(index + 1);
    await expect(answers.last()).toBeVisible();
  }
  await answers.last().getByRole('button', { name: '思考过程' }).click();
  await expect(answers.last()).toContainText('Mock thinking:');
  await expect(answers.first().getByText('思考过程')).toHaveCount(0);
  // The protocol checks above buffer SSE. Observe a live turn before releasing each next chunk.
  await page.unroute('**/messages/stream');
  const advance = async (stage: 'stage' | 'answer' | 'finish') => {
    const response = await page.request.post('http://127.0.0.1:3103/' + stage);
    expect(response.status()).toBe(204);
  };
  await advance('stage');
  await page.getByRole('combobox', { name: 'DeepSeek 模型' }).click();
  await page.getByRole('option', { name: 'DeepSeek Pro · 思考' }).click();
  await composer.fill('Verify incremental rendering');
  await page.getByTitle('发送').click();
  const latest = page.locator('.acongm-gpt-msg.is-assistant').last();
  await expect(latest.getByRole('button', { name: '思考中…' })).toBeVisible({ timeout: 15000 });
  await expect(latest.getByText(/Mock thinking:/)).toBeVisible();
  await expect(latest).not.toContainText('Mock response:');
  const stop = page.getByTitle('停止');
  await expect(stop).toBeVisible();
  await advance('answer');
  const answer = page.getByText('Mock response: staged answer', { exact: true });
  await expect(answer).toBeVisible();
  await expect(stop).toBeVisible();
  await advance('finish');
  await expect(stop).toHaveCount(0);
  await page.reload();
  await open();
  await expect(answer).toBeVisible({ timeout: 15000 });
  expect(guestSignups).toHaveLength(1);
});
