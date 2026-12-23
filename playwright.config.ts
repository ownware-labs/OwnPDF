import { defineConfig, devices } from '@playwright/test';

const PORT = 5231;
const chosen = (process.env.BROWSERS ?? 'chromium').split(',');
const browsers = { chromium: devices['Desktop Chrome'], firefox: devices['Desktop Firefox'], webkit: devices['Desktop Safari'] };

/** Tests use the built app, as a user gets it. Run "npm run build" first. */
export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/globalSetup.ts',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ...(process.env.CI ? [['html', { open: 'never' }] as const] : [])],
  use: { baseURL: `http://127.0.0.1:${PORT}/`, locale: 'en-US', actionTimeout: 8_000, screenshot: 'only-on-failure', viewport: { width: 1280, height: 860 } },
  projects: chosen.map((name) => ({ name, use: { ...browsers[name as keyof typeof browsers], viewport: { width: 1280, height: 860 } } })),
  webServer: { command: 'npx vite preview', port: PORT, reuseExistingServer: !process.env.CI },
});
