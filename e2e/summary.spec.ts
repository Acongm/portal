import { expect, test } from '@playwright/test';
import { installQualityGateMocks } from './fixtures/mock-quality-gate';

const endpoint = '/api/ai/summary';
const path = 'core/css/scss.mdx';

test('the summary API accepts only a known document path and backs off after failure', async ({
  request,
}) => {
  const post = (data: object) => request.post(endpoint, { data });
  expect((await post({ path, content: 'arbitrary body' })).status()).toBe(400);
  expect((await post({ path: '../hidden.mdx' })).status()).toBe(404);
  expect((await post({ path: 'core/index.mdx' })).status()).toBe(404);
  expect((await post({ path: 'x'.repeat(2049) })).status()).toBe(413);
  expect((await request.post(endpoint, { data: 'text' })).status()).toBe(415);
  expect(
    (
      await request.post(endpoint, { data: { path }, headers: { 'sec-fetch-site': 'cross-site' } })
    ).status(),
  ).toBe(403);
  const saved = await post({ path: 'golang/daily-golang/lesson-01.mdx' });
  expect(saved.status()).toBe(200);
  expect(await saved.json()).toHaveProperty('summary', expect.stringMatching(/\S/));
  const failure = await post({ path });
  expect(failure.status()).toBe(503);
  expect(failure.headers()['retry-after']).toBe('60');
  expect((await post({ path })).status()).toBe(429);
});

test('only opening the drawer fetches an uncached summary and reopening reuses it', async ({
  page,
}) => {
  await installQualityGateMocks(page);
  let calls = 0;
  await page.route('**' + endpoint, async (route) => {
    calls++;
    expect(route.request().postDataJSON()).toEqual({ path });
    await route.fulfill({ json: { summary: 'SCSS 按需摘要测试' } });
  });
  await page.goto('/docs/core/css/scss');
  const open = page.getByRole('button', { name: /AI 阅读助手|AI 助手/ });
  await expect(open).toBeVisible();
  expect(calls).toBe(0);
  await open.click();
  await expect(page.getByText('SCSS 按需摘要测试', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: /关闭/ }).first().click();
  await open.click();
  await expect(page.getByText('SCSS 按需摘要测试', { exact: false }).first()).toBeVisible();
  expect(calls).toBe(1);
});
