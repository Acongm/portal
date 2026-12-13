import { expect, test, type Page } from '@playwright/test';
import {
  CORE_PAGE_PATH,
  FIRST_ASSISTANT_REPLY,
  MOCK_CHAT_ID,
  MOCK_USER_ID,
  installQualityGateMocks,
} from './fixtures/mock-quality-gate';

async function openDocsDrawer(page: Page) {
  const fab = page.getByRole('button', { name: /AI 阅读助手|AI 助手/ });
  await expect(fab).toBeVisible({ timeout: 30_000 });
  await fab.click();
  await expect(page.getByRole('heading', { name: 'AI 阅读助手' })).toBeVisible();
}

async function readyComposer(page: Page) {
  const composer = page.locator('.acongm-gpt-composer__input');
  await expect(composer).toBeEnabled({ timeout: 30_000 });
  await expect(composer).not.toHaveAttribute('placeholder', /正在准备安全会话/);
  return composer;
}

test.describe('Platform v2 quality gate browser smoke (#37)', () => {
  test('home chrome keeps Chat and login controls visible', async ({ page }) => {
    await installQualityGateMocks(page);
    await page.goto('/');

    await expect(page.getByRole('link', { name: '打开 Chat' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole('button', { name: '登录' })).toBeVisible();

    const root = page.locator('html');
    const theme = page.locator('[data-theme-toggle]:visible');
    await page.emulateMedia({ colorScheme: 'light' });
    await theme.getByRole('button', { name: 'Dark', exact: true }).click();
    await expect(root).toHaveClass(/\bdark\b/);
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await theme.getByRole('button', { name: 'System', exact: true }).click();
    await expect(root).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await expect.poll(async () => {
      const cookies = await page.context().cookies();
      return cookies.find((cookie) => cookie.name === 'acongm-theme')?.value;
    }).toBe('system');
  });

  test('daily-news page mounts the docs assistant drawer', async ({ page }) => {
    await installQualityGateMocks(page);
    await page.goto('/docs/news/daily-news/2026-08-18');
    await expect(page.locator('#nd-page h1').first()).toContainText('2026年8月18日');
    await expect(page.locator('#nd-page p').first()).toHaveText(/\S+/);
    await page.getByRole('button', { name: /AI 阅读助手|AI 助手/ }).click();
    await expect(page.getByRole('heading', { name: 'AI 阅读助手' })).toBeVisible();
    await expect(page.locator('.acongm-gpt-composer__input')).toBeEnabled({
      timeout: 30_000,
    });
    await expect(page.locator('.acongm-chat-rd .acongm-gpt-thread')).toBeVisible();
  });

  test('docs knowledge picker opens above the composer and stays in view', async ({ page }) => {
    await installQualityGateMocks(page);
    await page.goto('/docs/core');
    await page.getByRole('button', { name: /AI 阅读助手|AI 助手/ }).click();
    await expect(page.locator('.acongm-gpt-composer__input')).toBeEnabled({
      timeout: 30_000,
    });

    await page.getByRole('button', { name: '添加知识' }).click();
    const menu = page.getByRole('listbox', { name: '关联知识' });
    await expect(menu).toBeVisible();

    const menuBox = await menu.boundingBox();
    const composerBox = await page.locator('.acongm-gpt-composer').boundingBox();
    const viewport = page.viewportSize();
    expect(menuBox).toBeTruthy();
    expect(composerBox).toBeTruthy();
    expect(viewport).toBeTruthy();
    expect(menuBox!.y).toBeGreaterThanOrEqual(0);
    expect(menuBox!.x).toBeGreaterThanOrEqual(0);
    expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual((viewport?.height ?? 0) + 1);
    expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual((viewport?.width ?? 0) + 1);
    expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual((composerBox?.y ?? 0) + 12);

    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
  });

  test('docs drawer restores history after close, reopen, and refresh', async ({ page }) => {
    await installQualityGateMocks(page);
    await page.goto('/docs/core');
    await openDocsDrawer(page);
    const composer = await readyComposer(page);
    const formattedReply = page
      .locator('.acongm-gpt-md')
      .getByRole('paragraph')
      .filter({ hasText: FIRST_ASSISTANT_REPLY });
    await composer.fill('persist drawer history');
    await page.getByTitle('发送').click();
    await expect(page.getByText(FIRST_ASSISTANT_REPLY)).toBeVisible({
      timeout: 30_000,
    });

    await expect(formattedReply).toHaveText(FIRST_ASSISTANT_REPLY);
    await page.getByRole('button', { name: '关闭助手' }).click();
    await expect(page.getByRole('heading', { name: 'AI 阅读助手' })).toHaveCount(0);

    await openDocsDrawer(page);
    await expect(page.getByText('persist drawer history')).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(FIRST_ASSISTANT_REPLY)).toBeVisible();

    await page.reload();
    await openDocsDrawer(page);
    await expect(page.getByText('persist drawer history')).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(FIRST_ASSISTANT_REPLY)).toBeVisible();
    await expect(formattedReply).toHaveText(FIRST_ASSISTANT_REPLY);
  });

  test('mobile docs keep the model and send controls usable in both themes', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 760 });
    await installQualityGateMocks(page);
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/docs/core');
      await openDocsDrawer(page);
      const composer = await readyComposer(page);
      const model = page.getByRole('combobox', { name: 'DeepSeek 模型' });
      await expect(model).toHaveValue('deepseek-flash');
      await expect(model).toBeInViewport({ ratio: 1 });
      await model.selectOption('deepseek-v4-pro');
      await expect(model).toHaveValue('deepseek-v4-pro');
      await composer.fill('mobile ' + scheme);
      const send = page.getByTitle('发送');
      await expect(send).toBeInViewport({ ratio: 1 });
      const post = page.waitForRequest((r) => r.url().endsWith('/messages/stream'));
      await send.click();
      expect((await post).postDataJSON()).toHaveProperty('model', 'deepseek-v4-pro');
      await expect(page.getByText('mobile ' + scheme)).toBeVisible();
      await expect(page.getByTitle('停止')).toHaveCount(0);
    }
  });

  test('docs A/B pages keep separate chat pointers and transcripts', async ({ page }) => {
    await installQualityGateMocks(page);
    await page.goto('/docs/core');
    await openDocsDrawer(page);
    const coreComposer = await readyComposer(page);
    await coreComposer.fill('message for doc core');
    await page.getByTitle('发送').click();
    await expect(page.getByText(FIRST_ASSISTANT_REPLY)).toBeVisible();
    await expect(page.getByText('message for doc core')).toBeVisible({
      timeout: 30_000,
    });

    await page.goto('/docs/golang/daily-golang/lesson-01');
    await openDocsDrawer(page);
    const golangComposer = await readyComposer(page);
    await expect(page.getByText('message for doc core')).toHaveCount(0);
    await golangComposer.fill('message for doc golang');
    await page.getByTitle('发送').click();
    await expect(page.getByTitle('停止')).toHaveCount(0);
    await expect(page.getByText('message for doc golang')).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText('message for doc core')).toHaveCount(0);

    await page.goto('/docs/core');
    await openDocsDrawer(page);
    await expect(page.getByText('message for doc core')).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText('message for doc golang')).toHaveCount(0);
  });

  test('history restore failures surface retry and avoid a second transcript', async ({
    page,
  }) => {
    const store = await installQualityGateMocks(page, {
      failHistoryRestore: true,
    });
    store.seedHistory(MOCK_CHAT_ID, 'seeded durable history', FIRST_ASSISTANT_REPLY);

    await page.goto('/docs/core');
    await page.evaluate(
      ({ userId, chatId, pagePath }) => {
        localStorage.setItem(`acongm.portal.chat.v2:${userId}:${pagePath}`, chatId);
      },
      { userId: MOCK_USER_ID, chatId: MOCK_CHAT_ID, pagePath: CORE_PAGE_PATH },
    );
    const blockedRestore = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/chats/${MOCK_CHAT_ID}`) && response.status() === 500,
      { timeout: 30_000 },
    );
    await page.reload();
    await blockedRestore;
    await openDocsDrawer(page);

    const composer = page.locator('.acongm-gpt-composer__input');
    await expect(page.getByText('history temporarily unavailable')).toBeVisible({
      timeout: 30_000,
    });
    await expect(composer).toBeDisabled({ timeout: 30_000 });
    await expect(page.getByText('seeded durable history')).toHaveCount(0);

    store.allowHistoryRestore();
    await page.locator('.portal-chat-restore-error button').click();
    await expect(composer).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByText('seeded durable history')).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(FIRST_ASSISTANT_REPLY)).toBeVisible();
    await expect(page.locator('.portal-chat-restore-error')).toHaveCount(0);
  });
});
