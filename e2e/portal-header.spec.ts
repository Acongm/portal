import { expect, test } from '@playwright/test';
import { installPortalUser } from './fixtures/portal-session';
import { installQualityGateMocks, MOCK_SUPABASE_URL } from './fixtures/mock-quality-gate';

test('a single header persists from the home page into real docs', async ({ page }) => {
  await installQualityGateMocks(page);
  await page.goto('/');
  const header = page.locator('#nd-nav');
  await expect(header).toHaveCount(1);
  await expect(header.getByRole('combobox', { name: '切换项目，当前Portal' })).toBeVisible();
  await header.evaluate((node) => node.setAttribute('data-persistent', 'true'));
  await page.locator('section').first().getByRole('link', { name: '前端核心' }).click();
  await expect(page.locator('#nd-page h1').first()).toHaveText('前端核心', { timeout: 30_000 });
  await expect(header).toHaveAttribute('data-persistent', 'true');
  await expect(header.locator('.portal-header-title')).toHaveText('前端核心');
  await expect(header.getByRole('combobox', { name: '切换项目，当前Portal' })).toBeVisible();
  await expect(header.getByRole('link', { name: '工程实践', exact: true })).toBeVisible();
  await expect(page.locator('#nd-subnav')).toHaveCount(0);
  await expect(page.locator('[data-search]:visible, [data-search-full]:visible')).toHaveCount(1);
  await expect(page.locator('#nd-sidebar .portal-nav-brand')).toHaveCount(0);
  await expect(page.locator('#nd-sidebar')).toBeVisible();
  await expect(header).toHaveCSS('height', '56px');
  await expect(page.locator('[data-sidebar-placeholder]')).toHaveCSS('top', '56px');
  await header.locator('[data-search-full]').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await header.locator('.portal-nav-brand').click();
  await expect(header.locator('.portal-header-title')).toHaveCount(0);
  await expect(header).toHaveAttribute('data-persistent', 'true');
});

test('mobile home keeps modules full width and articles skip the repeated breadcrumb', async ({ page }) => {
  await installQualityGateMocks(page);
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('/');
  const home = page.locator('section').first();
  await expect(home.getByRole('heading', { name: 'acongm', level: 1 })).toHaveCount(1);
  await expect(home.locator('img')).toBeHidden();
  const domains = home.getByRole('navigation', { name: '按领域浏览' });
  const last = domains.getByRole('link').last();
  await expect(last).not.toBeInViewport();
  await domains.hover();
  await page.mouse.wheel(1000, 0);
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 360);
  const card = page.locator('section [data-slot="card"]').first();
  await expect(card).toHaveCSS('border-top-width', '0px');
  await expect(card).toHaveCSS('width', '336px');
  await expect(card.getByRole('link')).toBeInViewport();
  const href = await last.getAttribute('href');
  if (!href) throw new Error('首页末项缺少链接');
  await last.click();
  await expect(page).toHaveURL(href);
  await page.goto('/docs/core/css/scss');
  const article = page.locator('#nd-page');
  await expect(article.locator('h1').first()).toBeVisible();
  await expect(article.locator('> :visible').first()).toHaveJSProperty('tagName', 'H1');
  await expect(article).toHaveCSS('width', '360px');
  const sample = article.locator('figure.shiki').first();
  await expect(sample).toHaveCSS('width', '360px');
  await expect(sample.getByRole('button')).toBeInViewport();
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 360);
});

test('mobile footer links stay clear of the floating assistant', async ({ page }) => {
  await installQualityGateMocks(page);
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/docs/core');
  const next = page.locator('#nd-page').getByRole('link', { name: /js 基础知识/ });
  const assistant = page.getByRole('button', { name: /AI 阅读助手|AI 助手/ });
  await expect(assistant).toBeVisible({ timeout: 30_000 });
  for (const width of [390, 320, 767, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 780 });
    await expect(next).toBeInViewport();
    await expect.poll(async () => {
      const [link, button] = await Promise.all([next.boundingBox(), assistant.boundingBox()]);
      if (!link || !button) return false;
      return link.x + link.width <= button.x || link.y + link.height <= button.y;
    }, { message: `文档翻页链接与助手按钮重叠，视口宽度 ${width}px` }).toBe(true);
  }
});

test('mobile docs retain the native drawer, shortcuts and search in one row', async ({ page }) => {
  await installQualityGateMocks(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/docs/core/css/scss');
  const header = page.locator('#nd-nav');
  await expect(header.locator('.portal-header-title')).toHaveText('常用 SCSS 宏');
  await expect(page.locator('[data-search]:visible, [data-search-full]:visible')).toHaveCount(1);
  await expect(page.locator('#nd-subnav')).toHaveCount(0);
  await expect(header).toHaveCSS('height', '56px');
  const sidebar = header.locator('[aria-controls="nd-sidebar-mobile"]');
  const assistant = page.getByRole('button', { name: /AI 阅读助手|AI 助手/ });
  await expect(assistant).toBeVisible();
  const button = await assistant.boundingBox();
  if (!button) throw new Error('找不到阅读助手按钮');
  await sidebar.click();
  await expect(page.locator('#nd-sidebar-mobile')).toBeVisible();
  await expect.poll(() => page.evaluate(({ x, y, width, height }) =>
    Boolean(document.elementFromPoint(x + width / 2, y + height / 2)?.closest('#nd-sidebar-mobile')),
    button,
  )).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#nd-sidebar-mobile')).not.toBeVisible();
  await expect(sidebar).toBeFocused();
  await assistant.click({ trial: true });
  const menu = header.getByRole('button', { name: 'Toggle Menu' });
  const project = header.getByRole('combobox', { name: '切换项目，当前Portal' });
  await expect(project).toBeVisible();
  await expect(project).toHaveText('');
  await menu.click();
  await expect(header.getByRole('link', { name: '前端核心' })).toBeVisible();
  await expect(project).toHaveCount(1);
  await project.click();
  await expect(page.getByRole('option', { name: '文档' })).toBeVisible();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Escape');
  await expect(project).toBeFocused();
  await header.locator('[data-search]').click();
  const search = page.getByRole('dialog');
  await expect(search).toBeVisible();
  await expect(search.getByRole('textbox')).toBeFocused();
  // 自动聚焦早于弹层入场结束，等控件可交互再验证一次 Escape 关闭。
  await search.getByRole('textbox').click({ trial: true });
  await page.keyboard.press('Escape');
  await expect(search).toHaveCount(0);
  for (const width of [320, 390, 768, 896, 1024, 1152, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    await expect
      .poll(() => header.locator('nav').evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBe(0);
    await expect(header.locator('.portal-header-title')).toBeVisible();
    await expect(project).toBeVisible();
    await expect(project).toHaveCount(1);
  }
});

test('standalone Portal login returns to the original document', async ({ page, baseURL }) => {
  await installQualityGateMocks(page);
  const doc = new URL('/docs/core', baseURL);
  await page.route('https://auth.acongm.com/**', (route) => route.fulfill({ body: 'Auth' }));
  await page.goto(doc.href);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.waitForURL('https://auth.acongm.com/login?*');
  expect(new URL(page.url()).searchParams.get('return_to')).toBe(doc.href);
});

test('standalone Portal logs out locally and keeps the open article', async ({ page, baseURL }) => {
  if (!baseURL) throw new Error('缺少 Portal 测试地址');
  await installQualityGateMocks(page);
  await installPortalUser(page, baseURL);
  await page.goto('/docs/core/css/scss');
  await page.locator('.acongm-auth-menu button').click();
  const menu = page.getByRole('menu', { name: '账号菜单' });
  await expect(menu.getByRole('menuitem', { name: '设置' })).toHaveAttribute('target', '_top');
  const signedOut = page.waitForResponse((response) =>
    response.url().startsWith(MOCK_SUPABASE_URL + '/auth/v1/logout') && response.request().method() === 'POST',
  );
  await menu.getByRole('menuitem', { name: '退出登录' }).click();
  expect((await signedOut).ok()).toBe(true);
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
  await expect(page).toHaveURL('/docs/core/css/scss');
  await expect(page.locator('#nd-page h1')).toHaveText('常用 SCSS 宏');
});

test('independent article switches to the Shell document entry', async ({ page }) => {
  await installQualityGateMocks(page);
  const target = 'http://localhost:8127/doc/core';
  await page.route(target, (route) => route.fulfill({ body: 'Shell' }));
  await page.goto('/docs/core');
  await page.getByRole('combobox', { name: '切换项目，当前Portal' }).click();
  await page.getByRole('option', { name: '文档' }).click();
  await page.waitForURL(target);
});

test('project switching and the search shortcut do not race initial hydration', async ({ page }) => {
  await installQualityGateMocks(page);
  const mismatches: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && /hydration-mismatch|tree hydrated/i.test(message.text())) {
      mismatches.push(message.text());
    }
  });
  await page.goto('/');
  await page.getByRole('combobox', { name: '切换项目，当前Portal' }).click();
  await expect(page.getByRole('option', { name: '文档' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(mismatches).toEqual([]);
});
