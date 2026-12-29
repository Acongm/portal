import { expect, test, type Page } from '@playwright/test';
import { installQualityGateMocks, MOCK_SUPABASE_URL, MOCK_ANON_KEY, MOCK_ACCESS_TOKEN } from './fixtures/mock-quality-gate';
import { installPortalUser } from './fixtures/portal-session';

const host = 'http://localhost:8127/';

const mountPortal = async (
  page: Page,
  baseURL?: string,
  { initialDoc = '/docs/core/css/scss', retained = false } = {},
) => {
  if (!baseURL) throw new Error('缺少 Portal 测试地址');
  await page.context().grantPermissions(['local-network-access'], { origin: host });
  await page.route(host, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html>
      <meta charset="utf-8">
      <style>body{margin:0}header{height:56px}.slot{height:calc(100dvh - 56px);overflow:auto}</style>
      <header><button id="swap">切换</button><button id="search">搜索</button>
      <button id="sidebar">目录</button><button id="dispose">卸载</button><button id="theme">主题</button><span id="detail"></span></header>
      <div class="slot remote-slot" id="portalSlot" ${retained ? 'data-project="portal"' : ''}></div>
      <div class="slot remote-slot" id="docsSlot" ${retained ? 'data-project="docs"' : ''} hidden></div>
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
            open(path) {
              history.pushState({project, path}, '', bridge.href(path));
              update({localPath: path});
            },
            href(path) { return '/portal' + path; },
            apiBase: '/api/portal',
          };
          mount(element, { bridge });
          theme.addEventListener('click', () => update({ theme: snapshot.theme === 'light' ? 'dark' : 'light' }));
          window.addEventListener('popstate', ({ state }) => {
            if (state?.project === project) update({ localPath: state.path });
          });
          return () => {
            update({active: !snapshot.active});
            if (snapshot.active) history.replaceState(
              {project, path: snapshot.localPath}, '', bridge.href(snapshot.localPath),
            );
          };
        }
        theme.addEventListener('click', () => document.documentElement.classList.toggle('dark'));
        const togglePortal = start('portal', portalSlot, '/', true);
        const toggleDocs = start('docs', docsSlot, ${JSON.stringify(initialDoc)}, false);
        swap.onclick = () => { togglePortal(); toggleDocs(); };
        search.onclick = () => current('search');
        sidebar.onclick = () => current('sidebar');
        dispose.onclick = () => { unmount(docsSlot); unmount(portalSlot); };
      </script>`,
  }));
  await page.goto(host);
};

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
  await installPortalUser(page, host);
  const preferences: string[] = [];
  let defaultModel = 'deepseek-v4-pro';
  await page.route('**/api/portal/user/settings', (route) => {
    expect(route.request().headers().authorization).toBe('Bearer ' + MOCK_ACCESS_TOKEN);
    preferences.push(route.request().method());
    return route.fulfill({ json: { effective: { chat: { defaultModel } } } });
  });
  await mountPortal(page, baseURL);
  const home = page.locator('#portalSlot');
  const docs = page.locator('#docsSlot');
  await expect(home.locator('h1')).toHaveText('acongm');
  await expect(home.locator('img').first()).toHaveAttribute('src', baseURL + '/logo.jpg');
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(home.locator('.ac-portal-remote')).toHaveCSS('background-color', 'rgb(247, 248, 250)');
  await page.locator('#theme').click();
  await expect(home.locator('.ac-portal-remote')).toHaveCSS('background-color', 'rgb(18, 20, 28)');
  await home.locator('section').first().getByRole('link', { name: '前端核心' }).click();
  await expect(home.locator('#nd-page h1')).toHaveText('前端核心');
  await page.locator('#swap').click();
  await expect(docs.locator('#nd-page h1')).toHaveText('常用 SCSS 宏');
  await expect(page.locator('#detail')).toHaveText('常用 SCSS 宏');
  await expect(docs.locator('#nd-docs-layout')).toHaveCSS('display', 'grid');
  await expect(docs.locator('.ac-portal-remote')).toHaveCSS('background-color', 'rgb(18, 20, 28)');
  expect(await docs.locator('#nd-page').evaluate((page) =>
    getComputedStyle(page).getPropertyValue('--color-fd-background').trim(),
  )).toBe('#12141c');
  await expect(docs.locator('#nd-page pre').first()).toBeVisible();
  await expect(docs.locator('#nd-sidebar')).toBeVisible();
  await expect(page.locator('#nd-page')).toHaveCount(1);
  await docs.locator('#nd-sidebar button[aria-haspopup="dialog"]').first().click({ timeout: 3000 });
  const menu = page.locator('[data-radix-popper-content-wrapper] .fd-scroll-container');
  await expect(menu).toBeVisible();
  expect(await menu.evaluate((node) => getComputedStyle(node).getPropertyValue('--background').trim())).toBe('#12141c');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await docs.evaluate((slot) => { slot.scrollTop = 410; });
  await page.locator('#swap').click();
  await expect(page.locator('#detail')).toHaveText('前端核心');
  await page.locator('#swap').click();
  await expect(page.locator('#detail')).toHaveText('常用 SCSS 宏');
  expect(await docs.evaluate((slot) => slot.scrollTop)).toBe(410);
  // 让下一篇正文的真实异步分块首次请求失败。重试后能读到正文，后退仍回到原先位置。
  const sidebar = await docs.locator('#nd-sidebar').elementHandle();
  const chunk = /\/mf\/static\/js\/async\/[^/?]+\.js$/;
  await page.route(chunk, (route) => route.abort('failed'), { times: 1 });
  await docs.locator('#nd-sidebar a[href$="/docs/core/JavaScript"]').first().click();
  await expect(docs.getByRole('alert')).toBeVisible();
  expect(await sidebar.evaluate((node) => node.isConnected)).toBe(true);
  await docs.getByRole('button', { name: '重试' }).click();
  await expect(docs.locator('#nd-page h1')).toHaveText('js 基础知识');
  expect(await docs.evaluate((slot) => slot.scrollTop)).toBe(0);
  await page.goBack();
  await expect(docs.locator('#nd-page h1')).toHaveText('常用 SCSS 宏');
  await expect.poll(() => docs.evaluate((slot) => slot.scrollTop)).toBe(410);
  expect(await sidebar.evaluate((node) => node.isConnected)).toBe(true);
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
  expect(preferences).toEqual([]);
  await docs.getByRole('button', { name: /AI 阅读助手/ }).click();
  await expect(docs.getByText('SCSS 按需摘要测试', { exact: false }).first()).toBeVisible();
  const model = docs.getByRole('combobox', { name: 'DeepSeek 模型' });
  await expect(model).toHaveText('DeepSeek Pro · 思考');
  await model.press('Enter');
  const option = docs.getByRole('option', { name: 'DeepSeek Flash' });
  await expect(option).toBeInViewport({ ratio: 1 });
  await option.click({ trial: true });
  await page.keyboard.press('Escape');
  await expect(model).toBeFocused();
  expect(preferences).toEqual(['GET']);
  const composer = docs.locator('.acongm-gpt-composer__input');
  await composer.fill('keep this draft');
  await page.locator('#swap').click();
  await expect(page.locator('#detail')).toHaveText('前端核心');
  defaultModel = 'deepseek-v4-flash';
  await page.locator('#swap').click();
  await expect(model).toHaveText('DeepSeek Flash');
  await expect(composer).toHaveValue('keep this draft');
  expect(preferences).toEqual(['GET', 'GET']);
  expect(summaries).toBe(1);
  expect(await docs.locator('.rc-drawer-content').evaluate((node) => node.getBoundingClientRect().top)).toBeGreaterThanOrEqual(56);
  await expect(docs.locator('.rc-drawer-content')).toHaveCSS('background-color', 'rgb(18, 20, 28)');
  await page.locator('#dispose').click();
  await expect(page.locator('.ac-portal-remote')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('慢网切文时目录保持可用，晚到的分块不会覆盖新正文，返回恢复锚点', async ({ page, baseURL }) => {
  await installQualityGateMocks(page);
  await mountPortal(page, baseURL, { initialDoc: '/docs/core/css/scss#滚动', retained: true });
  await expect(page.locator('#portalSlot h1')).toHaveText('acongm');
  await page.locator('#swap').click();
  const docs = page.locator('#docsSlot');
  const title = docs.locator('#nd-page h1');
  await expect(title).toHaveText('常用 SCSS 宏');
  await expect(docs.locator('#滚动')).toBeInViewport();
  await expect.poll(() => docs.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  const sidebar = await docs.locator('#nd-sidebar').elementHandle();
  await docs.locator('#nd-sidebar button[aria-haspopup="dialog"]').first().click();
  const menu = page.locator('[data-radix-popper-content-wrapper] .fd-scroll-container');
  await expect(menu).toBeVisible();
  // 模拟历史切换，不产生点击外部时由浮层自行触发的关闭。
  await page.locator('#swap').evaluate((button: HTMLButtonElement) => button.click());
  await expect(menu).toBeHidden();
  await expect(docs).toBeHidden();
  expect(await sidebar.evaluate((node) => node.isConnected)).toBe(true);
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('#swap').click();
  await expect(docs.locator('#滚动')).toBeInViewport();
  const chunk = /\/mf\/static\/js\/async\/[^/?]+\.js$/;
  const blocked = Promise.withResolvers<void>();
  const request = page.waitForRequest(chunk);
  await page.route(chunk, async (route) => {
    await blocked.promise;
    await route.continue();
  }, { times: 1 });
  const jsLink = docs.locator('#nd-sidebar a[href$="/docs/core/JavaScript"]').first();
  await jsLink.click();
  const pending = await request;
  try {
    await expect(docs.getByRole('progressbar', { name: 'js 基础知识' })).toBeInViewport();
    await expect(jsLink).toHaveAttribute('data-active', 'true');
    await expect(page.locator('#detail')).toHaveText('js 基础知识');
    const reactLink = docs.locator('#nd-sidebar a[href$="/docs/core/react"]').first();
    await reactLink.click();
    await expect(reactLink).toHaveAttribute('data-active', 'true');
    await expect(title).toHaveText('React（INDEX）');
  } finally {
    blocked.resolve();
  }
  const late = await pending.response();
  if (!late) throw new Error('被延迟的文章请求未返回');
  expect(late.ok()).toBe(true);
  await late.finished();
  await expect(title).toHaveText('React（INDEX）');
  await page.goBack();
  await expect(title).toHaveText('js 基础知识');
  await page.goBack();
  await expect(title).toHaveText('常用 SCSS 宏');
  await expect(docs.locator('#滚动')).toBeInViewport();
  expect(await sidebar.evaluate((node) => node.isConnected)).toBe(true);
});

test('联邦文档恢复会话失败时只显示一个警告，键盘重试恢复输入', async ({ page, baseURL }) => {
  await installQualityGateMocks(page);
  await page.setViewportSize({ width: 375, height: 812 });
  let available = false;
  let summaries = 0;
  await page.route('**/api/auth/public-config', (route) => available
    ? route.fulfill({ json: { supabaseUrl: MOCK_SUPABASE_URL, supabaseAnonKey: MOCK_ANON_KEY } })
    : route.fulfill({ status: 503 }));
  await page.route('**/api/auth/session', (route) => available
    ? route.fallback()
    : route.fulfill({ status: 503 }));
  await page.route('**/api/portal/ai/summary', (route) => {
    summaries++;
    return route.fulfill({ json: { summary: 'SCSS 按需摘要测试' } });
  });
  await mountPortal(page, baseURL);
  await expect(page.locator('#portalSlot h1')).toHaveText('acongm');
  await page.locator('#swap').click();
  const docs = page.locator('#docsSlot');
  await docs.getByRole('button', { name: '打开 AI 阅读助手' }).press('Enter');
  const warning = docs.locator('.portal-chat-auth-error');
  await expect(warning).toHaveRole('alert');
  await expect(docs.getByRole('alert')).toHaveCount(1);
  await expect(warning.getByRole('paragraph')).toHaveText('Session request failed');
  const composer = docs.locator('.acongm-gpt-composer__input');
  await expect(composer).toBeDisabled();
  expect(summaries).toBe(0);
  await expect(docs.getByRole('button', { name: '重试', exact: true })).toHaveCount(1);
  available = true;
  await warning.getByRole('button', { name: '重试', exact: true }).press('Enter');
  await expect(warning).toHaveCount(0);
  await expect(composer).toBeEnabled();
  await expect(docs.getByText('SCSS 按需摘要测试', { exact: false }).first()).toBeVisible();
  expect(summaries).toBe(1);
});

test('文章分块返回 404 时点击重试调用宿主 reloadModule 刷新并恢复正文', async ({ page, baseURL }) => {
  if (!baseURL) throw new Error('缺少 Portal 测试地址');
  await installQualityGateMocks(page);
  await page.context().grantPermissions(['local-network-access'], { origin: host });
  await page.route(host, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html>
      <header><span id="headerMarker">ok</span></header>
      <div id="sibling">keep</div>
      <div class="slot remote-slot" id="docsSlot"></div>
      <script type="module">
        window.reloadCalls = 0;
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
        const listeners = new Set();
        let snapshot = { project: 'docs', path: '/docs/core/css/scss', localPath: '/docs/core/css/scss', active: true, theme: 'light' };
        const update = (next) => {
          snapshot = { ...snapshot, ...next };
          for (const cb of listeners) cb();
        };
        const bridge = {
          getSnapshot: () => snapshot,
          subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); },
          setHeader() { return () => {}; },
          open(path) { update({ path, localPath: path }); },
          href(path) { return path; },
          apiBase: '/api/portal',
        };
        const launch = () => mount(docsSlot, {
          bridge,
          reloadModule: () => {
            window.reloadCalls += 1;
            unmount(docsSlot);
            launch();
          },
        });
        launch();
      </script>`,
  }));
  await page.goto(host);
  const docs = page.locator('#docsSlot');
  await expect(docs.locator('#nd-page h1')).toHaveText('常用 SCSS 宏');
  const chunk = /\/mf\/static\/js\/async\/[^/?]+\.js$/;
  let failedOnce = false;
  await page.route(chunk, async (route) => {
    if (!failedOnce) {
      failedOnce = true;
      return route.fulfill({ status: 404, body: 'Not found' });
    }
    return route.continue();
  });
  await docs.locator('#nd-sidebar a[href$="/docs/core/JavaScript"]').first().click();
  await expect(docs.getByRole('alert')).toBeVisible();
  await docs.getByRole('button', { name: '重试' }).click();
  await expect(docs.locator('#nd-page h1')).toHaveText('js 基础知识');
  expect(await page.evaluate(() => (window as unknown as { reloadCalls: number }).reloadCalls)).toBe(1);
  await expect(page.locator('#headerMarker')).toHaveText('ok');
  await expect(page.locator('#sibling')).toHaveText('keep');
});
