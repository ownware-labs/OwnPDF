/** Prints the HTML files in tests/fixtures/layout as PDF, with Chromium. Run it from the root: node tests/fixtures/make-layout.mjs */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from '@playwright/test';

const PORT = 5238;
const folder = 'tests/fixtures/layout/';
const noto = 'node_modules/@expo-google-fonts/noto-sans/';
const fonts = { '/fonts/body.ttf': `${noto}400Regular/NotoSans_400Regular.ttf`, '/fonts/bold.ttf': `${noto}700Bold/NotoSans_700Bold.ttf` };

const server = createServer((request, response) => {
  const font = fonts[request.url];
  const path = font ?? (request.url.startsWith('/images/') ? `tests/fixtures${request.url}` : folder + request.url);
  try {
    const body = readFileSync(path);
    response.writeHead(200, path.endsWith('.html') ? { 'content-type': 'text/html; charset=utf-8' } : {});
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(PORT);

const browser = await chromium.launch();
const page = await browser.newPage();
const only = process.argv.slice(2);
for (const file of readdirSync(folder).filter((name) => name.endsWith('.html') && (!only.length || only.includes(name)))) {
  await page.goto(`http://127.0.0.1:${PORT}/${file}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const pdf = await page.pdf({
    preferCSSPageSize: true, displayHeaderFooter: true, tagged: false, outline: false,
    headerTemplate: '<div style="font-size:8px;margin-left:18mm">Office paper report</div>',
    footerTemplate: '<div style="font-size:8px;width:100%;text-align:center">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
  });
  writeFileSync(folder + file.replace('.html', '.pdf'), pdf);
  console.log(file, pdf.length);
}
await browser.close();
server.close();
