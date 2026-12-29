import { defineConfig, devices } from '@playwright/test';

const api = 'http://127.0.0.1:3100/api';
const MOCK_SUPABASE_URL = 'http://mock-supabase.test';
const MOCK_ANON_KEY = 'mock-anon-key';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 1,
  timeout: 60_000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3310',
    // The floating trigger already honors prefers-reduced-motion.
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL },
    },
  ],
  webServer: {
    command: 'node scripts/generate-summaries-v1.mjs && pnpm --filter web build:remote && pnpm --filter web dev --port 3310',
    url: 'http://localhost:3310',
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      PORT: '3310',
      PLAYWRIGHT_TEST: '1',
      // No test run may charge a real summary provider.
      AI_API_KEY: '',
      AI_SUMMARY_ENDPOINT: '',
      AI_MODEL: 'deepseek-v4-flash',
      AUTH_SESSION_URL: api + '/auth/session',
      AI_CHATS_UPSTREAM_URL: api + '/chats',
      USER_API_UPSTREAM_URL: api + '/user',
      AI_CHAT_UPSTREAM_URL: api + '/ai/v1/chat/stream',
      NEXT_PUBLIC_AUTH_LOCAL: '1',
      NEXT_PUBLIC_SITE_URL: 'http://localhost:3310',
      NEXT_PUBLIC_CHAT_URL: 'https://chat.acongm.com',
      NEXT_PUBLIC_SUPABASE_URL: process.env.L5_SUPABASE_URL || MOCK_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.L5_SUPABASE_KEY || MOCK_ANON_KEY,
      NEXT_PUBLIC_AUTH_URL: 'https://auth.acongm.com',
    },
  },
});
