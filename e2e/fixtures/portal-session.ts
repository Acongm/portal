import { expect, type Page } from '@playwright/test';
import { MOCK_ACCESS_TOKEN, MOCK_SUPABASE_URL, MOCK_USER_ID } from './mock-quality-gate';

/**
 * __CUSTOM__TAG__
 * @purpose 以当前 Supabase SSR 的会话格式启动独立站，退出必须由真实客户端完成。
 * @reason 仅在本机或隔离服务设置浏览器状态，避免清空 localStorage 造成误判。
 */
export async function seedPortalSession(page: Page, baseURL: string, auth: string, session: unknown) {
  const host = new URL(auth).hostname.split('.')[0];
  await page.context().addCookies([{
    name: 'sb-' + host + '-auth-token',
    url: baseURL,
    value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'),
  }]);
}

export async function installPortalUser(page: Page, baseURL: string) {
  const email = 'portal@example.com';
  const user = {
    id: MOCK_USER_ID, email, role: 'authenticated', aud: 'authenticated',
    is_anonymous: false, app_metadata: { provider: 'email' }, user_metadata: {},
  };
  await seedPortalSession(page, baseURL, MOCK_SUPABASE_URL, {
    user, access_token: MOCK_ACCESS_TOKEN, token_type: 'bearer',
    expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'mock-refresh-token',
  });
  await page.route('**/api/user/info', (route) => route.fulfill({
    json: {
      id: user.id, email, isAnonymous: false, tier: 'user', role: 'viewer',
      profile: null, settings: { language: 'zh', theme: 'system', preferences: {} },
      userInfo: {
        id: user.id, email, displayName: 'Portal User', accountLabel: email, avatarUrl: null,
        isAnonymous: false, tier: 'user', role: 'viewer', source: 'auth',
      },
    },
  }));
  await page.route('**/api/auth/session', (route) => route.fulfill({
    json: { configured: true, authenticated: false },
  }));
}

export async function verifyPortalLogout(page: Page, auth: string) {
  await page.goto('/docs/core');
  const account = page.locator('.acongm-auth-menu button');
  const login = page.getByRole('button', { name: '登录', exact: true });
  await expect(account).toBeVisible({ timeout: 30_000 });
  if (auth === MOCK_SUPABASE_URL) await expect(account).toHaveAttribute('title', /Portal User/);
  await expect(login).toHaveCount(0);
  await account.click();
  const signedOut = page.waitForResponse((response) =>
    response.url().startsWith(auth + '/auth/v1/logout') && response.request().method() === 'POST');
  await page.getByRole('menuitem', { name: '退出登录' }).click();
  expect((await signedOut).ok()).toBe(true);
  await expect(login).toBeVisible();
  await expect(account).toHaveCount(0);
  await page.reload();
  await expect(login).toBeVisible();
  await expect(account).toHaveCount(0);
}
