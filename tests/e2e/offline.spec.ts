import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { expectSound, tags } from '../check.ts';
import { App, pdf } from './app.ts';

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };

/** Real hosts often send these two headers. Neither may stop the app from working offline. */
const HEADERS = { 'cache-control': 'no-store', vary: 'Origin' };

/** Serves the app like a simple host. "edit" can change a file on the way. */
async function serve(edit = (_file: string, data: Buffer): Buffer | string => data): Promise<{ home: string; close: () => Promise<void> }> {
  const server = createServer((request, response) => {
    const path = new URL(request.url!, 'http://x').pathname;
    const file = path === '/' ? 'index.html' : decodeURIComponent(path.slice(1));
    readFile(join('dist', file)).then(
      (data) => response.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(edit(file, data)),
      () => response.writeHead(404).end());
  });
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  return {
    home: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    async close() {
      const closed = new Promise((resolve) => { server.close(resolve); });
      server.closeAllConnections();
      await closed;
    },
  };
}
const installed = (page: Page) => expect(page.getByText('Works offline')).toBeVisible({ timeout: 25_000 });

test('works after the server is gone, also after a reload', async ({ page }) => {
  const { home, close } = await serve();
  await page.goto(home);
  await installed(page);
  await close();

  await page.reload();
  const app = new App(page);
  await page.goto(`${home}#/delete`);
  await app.add(pdf('small'));
  await app.button('Page 1').click();
  await app.run('Delete 1 page');
  expect(tags(await expectSound((await app.file()).bytes))).toEqual(['SMALL-2', 'SMALL-3', 'SMALL-4', 'SMALL-5']);
  await page.goto(`${home}#/read`);
  await app.add(pdf('chinese-no-font'));
  await expect(page.getByText('合同第一页')).toBeVisible();
});

test('the first visit is not a new version, also on a slow device', async ({ page }) => {
  // On a slow device Safari can tell the page "installed" when the service worker is already in control. Here it is always so.
  await page.addInitScript(() => {
    const add = ServiceWorker.prototype.addEventListener as (this: ServiceWorker, type: string, listener: () => void) => void;
    ServiceWorker.prototype.addEventListener = function (this: ServiceWorker, type: string, listener: () => void): void {
      add.call(this, type, () => {
        if (this.state !== 'installed') return listener();
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          Object.defineProperty(this, 'state', { value: 'installed', configurable: true });
          listener();
          delete (this as { state?: string }).state;
          document.documentElement.dataset.late = 'yes';
        }, { once: true });
      });
    } as typeof ServiceWorker.prototype.addEventListener;
  });
  await page.goto('./');
  await installed(page);
  await expect(page.locator('html')).toHaveAttribute('data-late', 'yes');
  await expect(page.getByText('A new version is ready')).toHaveCount(0);
});

test('a new version is offered at the next visit, and "Reload" starts it', async ({ page }) => {
  let isNew = false;
  const { home, close } = await serve((file, data) => {
    if (!isNew) return data;
    if (file === 'sw.js') return data.toString().replace("const VERSION = '", "const VERSION = 'new-");
    return file === 'index.html' ? data.toString().replace('<html', '<html data-version="new"') : data;
  });
  await page.goto(home);
  await installed(page);
  await expect(page.getByText('A new version is ready')).toHaveCount(0);
  isNew = true;
  await page.reload();
  await expect(page.getByText('A new version is ready')).toBeVisible({ timeout: 25_000 });
  await expect(page.locator('html'), 'the old version stays until the user wants the new one').not.toHaveAttribute('data-version', 'new');
  await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-version', 'new');
  await installed(page);
  await expect(page.getByText('A new version is ready')).toHaveCount(0);
  await close();
});
