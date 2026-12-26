import { expect, test } from '@playwright/test';
import { installQualityGateMocks, MOCK_SUPABASE_URL, MOCK_ANON_KEY } from './fixtures/mock-quality-gate';

test('真实联邦容器加载两个独立入口，保留阅读状态并委托搜索和侧栏', async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installQualityGateMocks(page);
  await page.route('**/api/auth/public-config', (route) => route.fulfill({
    json: { supabaseUrl: MOCK_SUPABASE_URL, supabaseAnonKey: MOCK_ANON_KEY },
  }));
  let summaries = 0;
  await page.route('**/api/portal/ai/summary', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ path: 'core/css/scss.mdx' });
    summaries++;
    await route.fulfill({ json: { summary: 'SCSS 按需摘要测试' } });
  });
  await page.route('**/api/portal/search*', (route) => route.fulfill({ json: [] }));
  const host = 'http://localhost:8127/';
  await page.context().grantPermissions(['local-network-access'], { origin: host });
  await page.route(host, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html>
      <style>body{margin:0}header{height:56px}.slot{height:calc(100dvh - 56px);overflow:auto}</style>
      <header><button id="swap">切换</button><button id="search">搜索</button>
      <button id="sidebar">目录</button><button id="dispose">卸载</button><span id="detail"></span></header>
      <div class="slot" id="portalSlot"></div><div class="slot" id="docsSlot" hidden></div>
      <script type="module">
        const base = '${baseURL}/mf/';
        const { name, metaData } = await (await fetch(base + 'mf-manifest.json')).json();
        const entry = document.createElement('script');
        entry.src = base + metaData.remoteEntry.name;
        await new Promise((resolve, reject) => {
          entry.onload = resolve;
          entry.onerror = reject;
          document.head.append(entry);
        });
        await window[name].init({});
        const { mount, unmount } = (await window[name].get('./Module'))();
        let current;
        function start(project, element, localPath, active) {
          const listeners = new Set();
          let snapshot = { project, path: localPath, localPath, active, theme: 'light' };
          function update(data) {
            snapshot = { ...snapshot, ...data };
            element.hidden = !snapshot.active;
            for (const listener of listeners) listener();
          }
          const bridge = {
            getSnapshot: () => snapshot,
            subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); },
            setHeader(config, action) {
              current = action;
              detail.textContent = config.detail || '';
              return () => { if (current === action) current = undefined; };
            },
            open(path) { update({localPath: path}); },
            href(path) { return '/portal' + path; },
            apiBase: '/api/portal',
          };
          mount(element, { bridge });
          return () => update({active: !snapshot.active});
        }
        const togglePortal = start('portal', portalSlot, '/', true);
        const toggleDocs = start('docs', docsSlot, '/docs/core/css/scss', false);
        swap.onclick = () => { togglePortal(); toggleDocs(); };
        search.onclick = () => current('search');
        sidebar.onclick = () => current('sidebar');
        dispose.onclick = () => { unmount(docsSlot); unmount(portalSlot); };
      </script>`,
  }));
  await page.goto(host);
  const home = page.locator('#portalSlot');
  const docs = page.locator('#docsSlot');
  await expect(home.locator('h1')).toHaveText('acongm');
  await expect(home.locator('img').first()).toHaveAttribute('src', baseURL + '/logo.jpg');
  await expect(page.locator('iframe')).toHaveCount(0);
  await home.locator('section').first().getByRole('link', { name: '前端核心' }).click();
  await expect(home.locator('#nd-page h1')).toHaveText('前端核心');
  await page.locator('#swap').click();
  await expect(docs.locator('#nd-page h1')).toHaveText('常用 SCSS 宏');
  await expect(page.locator('#detail')).toHaveText('常用 SCSS 宏');
  await expect(docs.locator('#nd-docs-layout')).toHaveCSS('display', 'grid');
  await expect(docs.locator('#nd-page pre').first()).toBeVisible();
  await expect(docs.locator('#nd-sidebar')).toBeVisible();
  await expect(page.locator('#nd-page')).toHaveCount(1);
  await docs.evaluate((slot) => { slot.scrollTop = 410; });
  await page.locator('#swap').click();
  await expect(page.locator('#detail')).toHaveText('前端核心');
  await page.locator('#swap').click();
  await expect(page.locator('#detail')).toHaveText('常用 SCSS 宏');
  expect(await docs.evaluate((slot) => slot.scrollTop)).toBe(410);
  await page.locator('#search').click();
  const search = page.getByRole('dialog').getByRole('textbox');
  await expect(search).toBeVisible();
  const query = page.waitForRequest('**/api/portal/search*');
  await search.fill('scss');
  await query;
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
  await page.setViewportSize({ width: 390, height: 780 });
  await page.locator('#sidebar').click();
  await expect(docs.locator('#nd-sidebar-mobile')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(docs.locator('#nd-sidebar-mobile')).toBeHidden();
  expect(summaries).toBe(0);
  await docs.getByRole('button', { name: /AI 阅读助手/ }).click();
  await expect(docs.getByText('SCSS 按需摘要测试', { exact: false }).first()).toBeVisible();
  expect(summaries).toBe(1);
  await page.locator('#dispose').click();
  await expect(page.locator('.ac-portal-remote')).toHaveCount(0);
  expect(errors).toEqual([]);
});
