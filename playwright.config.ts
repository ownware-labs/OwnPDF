import { defineConfig, devices } from '@playwright/test';
import { onPhone } from './tests/e2e/phone.ts';

const PORT = 5231;
const chosen = (process.env.BROWSERS ?? 'chromium').split(',');
const browsers = { chromium: devices['Desktop Chrome'], firefox: devices['Desktop Firefox'], webkit: devices['Desktop Safari'] };

/** A picture that moves, in place of a real camera. Nobody is asked. */
const camera = {
  chromium: { permissions: ['camera'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } },
  firefox: { launchOptions: { firefoxUserPrefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } } },
  webkit: { permissions: ['camera'] },
};

/** The app on a phone: one page for all tests, and no server. Left out: the stand-in for the app, the Office tools, and what only a web server can do. */
const phone = { name: 'phone', timeout: 90_000, testIgnore: ['**/android.spec.ts', '**/office.spec.ts', '**/offline.spec.ts'] };

/** Tests use the built app, as a user gets it. Run "npm run build" first. */
export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/globalSetup.ts',
  fullyParallel: true,
  workers: onPhone ? 1 : process.env.CI ? 2 : 4,
  expect: { timeout: 10_000 },
  reporter: [['list'], ...(process.env.CI ? [['html', { open: 'never' }] as const] : [])],
  use: { baseURL: `http://127.0.0.1:${PORT}/`, locale: 'en-US', actionTimeout: 8_000, screenshot: 'only-on-failure', viewport: { width: 1280, height: 860 } },
  // WebKit on Linux needs three to seven times as long as Chromium. A click still has only eight seconds, so a page that hangs is found.
  projects: onPhone ? [phone] : chosen.map((name) => ({ name, timeout: name === 'webkit' ? 90_000 : 45_000, use: { ...browsers[name as keyof typeof browsers], ...camera[name as keyof typeof camera], viewport: { width: 1280, height: 860 } } })),
  webServer: onPhone ? undefined : { command: 'npx vite preview', port: PORT, reuseExistingServer: !process.env.CI },
});
