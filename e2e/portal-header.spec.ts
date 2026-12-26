import { expect, test } from '@playwright/test';
import { installPortalUser } from './fixtures/portal-session';
import { installQualityGateMocks } from './fixtures/mock-quality-gate';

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

for (const action of ['login', 'logout'] as const) {
  test(`embedded Portal opens ${action} at the top and returns to the original document`, async ({ page, baseURL }) => {
    if (!baseURL) throw new Error('缺少 Portal 测试地址');
    await installQualityGateMocks(page);
    if (action === 'logout') await installPortalUser(page, baseURL);
    const shell = 'http://localhost:8127/';
    const doc = new URL('/docs/core', baseURL);
    await page.context().grantPermissions(['local-network-access'], { origin: shell });
    await page.route(shell, (route) => route.fulfill({
      contentType: 'text/html',
      body: `<iframe width="1200" height="720" src="${doc.href}"></iframe>`,
    }));
    await page.route('https://auth.acongm.com/**', (route) => route.fulfill({ body: 'Auth' }));
    await page.goto(shell);
    const portal = page.frameLocator('iframe');
    if (action === 'login') {
      await portal.getByRole('button', { name: '登录', exact: true }).click();
    } else {
      await portal.locator('.acongm-auth-menu button').click();
      await expect(portal.getByRole('menuitem', { name: '设置' })).toHaveAttribute('target', '_top');
      await portal.getByRole('menuitem', { name: '退出登录' }).click();
    }
    await page.waitForURL('https://auth.acongm.com/' + action + '?*');
    expect(new URL(page.url()).searchParams.get('return_to')).toBe(doc.href);
  });
}

test('a hosted document delegates the header while retaining Fumadocs theme and search', async ({ page, baseURL }) => {
  await installQualityGateMocks(page);
  const shell = 'http://localhost:8127/';
  const doc = new URL('/docs/core', baseURL);
  await page.context().grantPermissions(['local-network-access'], { origin: shell });
  await page.route(shell, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<body>
      <script>
        addEventListener('message', ({ origin, source, data }) => {
          if (origin !== '${doc.origin}' || data.app !== 'portal') return;
          if (data.type === 'acongm:hello') {
            source.postMessage({ type: 'acongm:init', theme: 'dark', header: 'host' }, origin);
          }
          if (data.type === 'acongm:header') document.body.dataset.title = data.header.detail;
        });
      </script>
      <iframe width="1200" height="720" src="${doc.href}"></iframe>
    </body>`,
  }));
  await page.goto(shell);
  const portal = page.frameLocator('iframe');
  await expect(page.locator('body')).toHaveAttribute('data-title', '前端核心');
  await expect(portal.locator('#nd-nav')).toHaveCount(0);
  await expect(portal.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.evaluate((origin) => {
    window.frames[0].postMessage({ type: 'acongm:theme', theme: 'light' }, origin);
    window.frames[0].postMessage({ type: 'acongm:header-action', action: 'search' }, origin);
  }, doc.origin);
  await expect(portal.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(portal.getByRole('dialog')).toBeVisible();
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
