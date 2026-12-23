import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test } from '@playwright/test';
import { expectSound, tags } from '../check.ts';
import { App, pdf } from './app.ts';

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };

/** Real hosts often send these two headers. Neither may stop the app from working offline. */
const HEADERS = { 'cache-control': 'no-store', vary: 'Origin' };

test('works after the server is gone, also after a reload', async ({ page }) => {
  const server = createServer((request, response) => {
    const path = new URL(request.url!, 'http://x').pathname;
    const file = join('dist', path === '/' ? 'index.html' : decodeURIComponent(path));
    readFile(file).then(
      (data) => response.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(data),
      () => response.writeHead(404).end());
  });
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const home = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  await page.goto(home);
  await expect(page.getByText('Works offline')).toBeVisible({ timeout: 25_000 });
  const closed = new Promise((resolve) => { server.close(resolve); });
  server.closeAllConnections();
  await closed;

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
