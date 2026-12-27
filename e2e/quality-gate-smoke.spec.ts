import { expect, test, type Page } from '@playwright/test';
import {
  CORE_PAGE_PATH,
  FIRST_ASSISTANT_REPLY,
  MOCK_CHAT_ID,
  MOCK_ACCESS_TOKEN,
  MOCK_SUPABASE_URL,
  MOCK_USER_ID,
  installQualityGateMocks,
} from './fixtures/mock-quality-gate';

import { installPortalUser, verifyPortalLogout } from './fixtures/portal-session';

test('standalone portal clears the account menu after logout and refresh', async ({ page, baseURL }) => {
  await installQualityGateMocks(page);
  await installPortalUser(page, baseURL!);
  await verifyPortalLogout(page, MOCK_SUPABASE_URL);
});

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
  test('home keeps the project switcher, login and theme controls', async ({ page }) => {
    await installQualityGateMocks(page);
    await page.goto('/');

    const projects = page.getByRole('combobox', { name: '切换项目，当前Portal' });
    await expect(projects).toBeVisible({ timeout: 30_000 });
    await projects.click();
    const options = page.getByRole('option');
    await expect(options).toHaveCount(6);
    await expect(options.nth(0)).toHaveAccessibleName('Portal');
    await expect(options.nth(1)).toHaveAccessibleName('文档');
    await expect(options.nth(2)).toHaveAccessibleName('Chat');
    await expect(options.nth(3)).toHaveAccessibleName('教育');
    await expect(options.nth(4)).toHaveAccessibleName('家庭助手');
    await expect(options.nth(5)).toHaveAccessibleName('笔记');
    await page.keyboard.press('Escape');
    await expect(projects).toBeFocused();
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
    const snapshots: string[] = [];
    page.on('request', (req) => {
      if (req.url().endsWith('/summaries-v1.json')) snapshots.push(req.url());
    });
    await page.goto('/docs/news/daily-news/2026-08-18');
    await expect(page.locator('#nd-page h1').first()).toContainText('2026年8月18日');
    await expect(page.locator('#nd-page p').first()).toHaveText(/\S+/);
    await page.getByRole('button', { name: /AI 阅读助手|AI 助手/ }).click();
    await expect(page.getByRole('heading', { name: 'AI 阅读助手' })).toBeVisible();
    await expect(page.locator('.acongm-gpt-composer__input')).toBeEnabled({
      timeout: 30_000,
    });
    await expect(page.locator('.acongm-chat-rd .acongm-gpt-thread')).toBeVisible();
    expect(snapshots).toHaveLength(0);
  });

  test('desktop drawer leaves code blocks visible and restores the article width', async ({ page }) => {
    await installQualityGateMocks(page);
    // 布局测试与摘要接口的限流测试使用同一篇文章，避免提前消耗首次请求。
    await page.route('**/api/ai/summary', (route) => {
      expect(route.request().postDataJSON()).toEqual({ path: 'core/css/scss.mdx' });
      return route.fulfill({ json: { summary: 'SCSS 按需摘要测试' } });
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/docs/core/css/scss');
    const code = page.locator('#nd-page figure').first();
    await expect(code).toBeVisible();
    const width = await code.evaluate((el) => el.clientWidth);
    await openDocsDrawer(page);
    const drawer = page.locator('.acongm-chat-shell');
    for (const viewport of [1280, 1180, 1440, 1280]) {
      await page.setViewportSize({ width: viewport, height: 800 });
      await expect.poll(async () => {
        const [block, panel] = await Promise.all([code.boundingBox(), drawer.boundingBox()]);
        return block && panel && block.width > 0 && block.x + block.width <= panel.x;
      }).toBe(true);
    }
    await page.getByRole('button', { name: '关闭助手' }).click();
    await expect.poll(() => code.evaluate((el) => el.clientWidth)).toBe(width);
  });

  test('docs knowledge picker opens above the composer and stays in view', async ({ page }) => {
    await installQualityGateMocks(page);
    let snapshots = 0;
    await page.route('**/summaries-v1.json', (route) => {
      snapshots++;
      if (snapshots === 1) return route.fulfill({ status: 503, body: 'unavailable' });
      return route.fulfill({
        json: { version: 1, files: { '/core/PickerArticle.mdx': { status: 'success' } } },
      });
    });
    await page.goto('/docs/core');
    await page.getByRole('button', { name: /AI 阅读助手|AI 助手/ }).click();
    await expect(page.locator('.acongm-gpt-composer__input')).toBeEnabled({
      timeout: 30_000,
    });

    expect(snapshots).toBe(0);
    const add = page.getByRole('button', { name: '添加知识' });
    const failure = page.waitForResponse(
      (res) => res.url().endsWith('/summaries-v1.json') && res.status() === 503,
    );
    await add.click();
    await failure;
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
    await expect(add).toBeVisible();
    await add.click();
    await expect.poll(() => snapshots).toBe(2);
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(add).toBeVisible();
    await add.click();
    await expect(menu).toBeVisible();
    expect(snapshots).toBe(2);
  });

  test('mobile knowledge options can be scrolled and clicked above the docs drawer', async ({ page }) => {
    await installQualityGateMocks(page);
    await page.setViewportSize({ width: 390, height: 480 });
    const files = Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [
        `/core/Article${String(i + 1).padStart(2, '0')}.mdx`,
        { status: 'success' },
      ]),
    );
    await page.route('**/summaries-v1.json', (route) =>
      route.fulfill({ json: { version: 1, files } }),
    );
    await page.goto('/docs/core');
    await openDocsDrawer(page);
    await readyComposer(page);
    await page.getByRole('button', { name: '添加知识' }).click();
    const menu = page.getByRole('listbox', { name: '关联知识' });
    const last = menu.getByRole('option', { name: /Article12/ });
    await expect(last).toBeAttached();
    await expect(menu).toBeInViewport({ ratio: 1 });
    for (let i = 1; i < 12; i++) await page.keyboard.press('ArrowDown');
    await expect(last).toHaveAttribute('aria-selected', 'true');
    await expect(last.getByText('Article12', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(last.getByText('article · core', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(menu.getByRole('button', { name: '关闭' })).toBeInViewport({ ratio: 1 });
    await last.click();
    await expect(menu).toBeHidden();
    await expect(page.getByRole('button', { name: '移除 Article12' })).toBeVisible();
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
    const sending = page.waitForRequest('**/messages/stream');
    await page.getByTitle('发送').click();
    const request: unknown = (await sending).postDataJSON();
    expect(request).not.toHaveProperty('model');
    expect(request).toHaveProperty('context.content', expect.stringMatching(/\S/));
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
      const drawer = page.locator('.acongm-chat-shell');
      const thread = drawer.locator('.acongm-gpt-thread');
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${scheme}\\b`));
      for (const property of ['background-color', 'color']) {
        const expected = await drawer.evaluate(
          (el, name) => getComputedStyle(el).getPropertyValue(name),
          property,
        );
        await expect(thread).toHaveCSS(property, expected);
      }
      const model = page.getByRole('combobox', { name: 'DeepSeek 模型' });
      await expect(model).toHaveText('DeepSeek Flash');
      await expect(model).toBeInViewport({ ratio: 1 });
      await model.click();
      await page.getByRole('option', { name: 'DeepSeek Pro · 思考' }).click();
      await expect(model).toHaveText('DeepSeek Pro · 思考');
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

  test('loading the previous page keeps the latest drawer reply', async ({ page }) => {
    await installQualityGateMocks(page);
    await page.addInitScript(({ userId, pagePath, chatId }) => {
      localStorage.setItem(`acongm.portal.chat.v2:${userId}:${pagePath}`, chatId);
    }, { userId: MOCK_USER_ID, pagePath: CORE_PAGE_PATH, chatId: MOCK_CHAT_ID });
    const history = Array.from({ length: 120 }, (_, i) => ({
      id: 'row-' + i,
      chat_id: MOCK_CHAT_ID,
      user_id: MOCK_USER_ID,
      parent_message_id: i ? 'row-' + (i - 1) : null,
      created_at: new Date(i * 1000).toISOString(),
      role: i % 2 ? 'assistant' : 'user',
      parts: [{ type: 'text', text: '文档历史 ' + i }],
      metadata: {},
    }));
    const url = '/api/chats/' + MOCK_CHAT_ID;
    await page.route((request) => request.pathname === url, (route) => route.fulfill({
      json: {
        chat: { id: MOCK_CHAT_ID, user_id: MOCK_USER_ID, page_path: CORE_PAGE_PATH },
        messages: history.slice(20), prevCursor: 'row-20',
      },
    }));
    await page.route((request) => request.pathname === url + '/messages', (route) => route.fulfill({
      json: { messages: history.slice(0, 20), prevCursor: null },
    }));
    await page.goto('/docs/core');
    await openDocsDrawer(page);
    await expect(page.getByText('文档历史 119', { exact: true })).toBeVisible();
    const composer = await readyComposer(page);
    await composer.fill('上翻前的追问');
    await page.getByTitle('发送').click();
    const answer = page.getByText(FIRST_ASSISTANT_REPLY, { exact: true });
    await expect(answer).toBeVisible();
    await page.locator('.acongm-gpt-thread__viewport').evaluate((node) => node.scrollTo(0, 0));
    await expect(page.getByText('文档历史 0', { exact: true })).toBeVisible();
    await expect(page.getByText('上翻前的追问', { exact: true })).toHaveCount(1);
    await expect(answer).toHaveCount(1);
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
    const restores: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === `/api/chats/${MOCK_CHAT_ID}`) {
        restores.push(request.method());
      }
    });
    await page.reload();
    await expect(page.getByRole('button', { name: '打开 AI 阅读助手' })).toBeVisible();
    // 访客身份异步恢复后才有历史指针，等首屏网络空闲再统计未打开时的请求。
    await page.waitForLoadState('networkidle');
    expect(restores).toEqual([]);
    const blockedRestore = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/chats/${MOCK_CHAT_ID}`) && response.status() === 500,
      { timeout: 30_000 },
    );
    await openDocsDrawer(page);
    await blockedRestore;
    expect(restores).toEqual(['GET']);

    const composer = page.locator('.acongm-gpt-composer__input');
    await expect(page.getByText('history temporarily unavailable')).toBeVisible({
      timeout: 30_000,
    });
    await expect(composer).toBeDisabled({ timeout: 30_000 });
    await expect(page.getByText('seeded durable history')).toHaveCount(0);

    const warning = page.locator('.portal-chat-restore-error');
    await expect(warning).toHaveRole('alert');
    await expect(warning.getByRole('paragraph')).toHaveText('history temporarily unavailable');
    store.allowHistoryRestore();
    await warning.getByRole('button', { name: '重试', exact: true }).press('Enter');
    await expect(composer).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByText('seeded durable history')).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(FIRST_ASSISTANT_REPLY)).toBeVisible();
    await expect(page.locator('.portal-chat-restore-error')).toHaveCount(0);
    expect(restores).toEqual(['GET', 'GET']);
  });
});

test('the account menu has an accessible name and returns keyboard focus', async ({ page, baseURL }) => {
  if (!baseURL) throw new Error('缺少 Portal 测试地址');
  await installQualityGateMocks(page);
  await installPortalUser(page, baseURL);
  await page.goto('/docs/core');
  const account = page.getByRole('button', { name: /Portal User/ });
  await account.press('Enter', { timeout: 10_000 });
  const menu = page.getByRole('menu');
  await expect(menu).toHaveAccessibleName('账号菜单');
  const settings = menu.getByRole('menuitem', { name: '设置', exact: true });
  await expect(settings).toHaveAttribute('href', 'https://auth.acongm.com/account#settings');
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowUp');
  await expect(settings).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(account).toBeFocused();
});

test('the document assistant keeps its hit target stable with animations enabled', async ({ page }) => {
  await installQualityGateMocks(page);
  const settings: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/user/settings') settings.push(request.method());
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/docs/core');
  const trigger = page.getByRole('button', { name: '打开 AI 阅读助手' });
  await expect(trigger).toBeVisible();
  const moving = await trigger.evaluate(async (button) => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return button.getAnimations().some(({ effect }) =>
      effect instanceof KeyframeEffect &&
      effect.getTiming().iterations === Infinity &&
      effect.getKeyframes().some((frame) => frame.transform || frame.translate),
    );
  });
  expect(moving).toBe(false);
  await trigger.click();
  await readyComposer(page);
  expect(settings).toEqual([]);
});

test('only an opened authenticated drawer reads the model preference and keeps the current turn', async ({ page, baseURL }) => {
  if (!baseURL) throw new Error('缺少 Portal 测试地址');
  await installQualityGateMocks(page);
  await installPortalUser(page, baseURL);
  const requests: string[] = [];
  await page.route('**/api/user/settings', (route) => {
    requests.push(route.request().method());
    expect(route.request().headers().authorization).toBe('Bearer ' + MOCK_ACCESS_TOKEN);
    return route.fulfill({ json: { effective: { chat: { defaultModel: 'deepseek-v4-pro' } } } });
  });
  await page.goto('/docs/core');
  await expect(page.getByTitle(/Portal User/)).toBeVisible();
  expect(requests).toEqual([]);
  await openDocsDrawer(page);
  const composer = await readyComposer(page);
  const model = page.getByRole('combobox', { name: 'DeepSeek 模型' });
  await expect(model).toHaveText('DeepSeek Pro · 思考');
  expect(requests).toEqual(['GET']);
  await composer.fill('keep this draft');
  await model.click();
  await page.getByRole('option', { name: 'DeepSeek Flash' }).click();
  await page.getByRole('button', { name: '关闭助手' }).click();
  await openDocsDrawer(page);
  await expect(model).toHaveText('DeepSeek Flash');
  await expect(composer).toHaveValue('keep this draft');
  const sending = page.waitForRequest('**/messages/stream');
  await page.getByTitle('发送').click();
  expect((await sending).postDataJSON()).toHaveProperty('model', 'deepseek-flash');
  await expect(page.getByText(FIRST_ASSISTANT_REPLY)).toBeVisible();
  expect(requests).toEqual(['GET']);
});
