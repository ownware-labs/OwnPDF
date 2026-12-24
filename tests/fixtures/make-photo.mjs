/** Makes paper-photo.jpg: a letter on a dark table, seen from the side, with a shadow and the yellow light of a lamp. Run it from the root: node tests/fixtures/make-photo.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const latin = `data:font/ttf;base64,${readFileSync('node_modules/@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf').toString('base64')}`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1300 }, deviceScaleFactor: 2 });
await page.setContent(`<style>@font-face{font-family:L;src:url(${latin})}
  body{margin:0}.table{position:relative;height:1300px;overflow:hidden;background:repeating-linear-gradient(86deg,#4a3424 0 38px,#54392a 38px 41px,#432e20 41px 90px);display:grid;place-items:center;perspective:2100px}
  main{position:relative;width:760px;height:1075px;box-sizing:border-box;padding:80px 76px;background:#fff;color:#20242c;font:23px/1.6 L;transform:rotateX(16deg) rotateY(-9deg) rotateZ(4deg);box-shadow:0 8px 40px #0009}
  h1{font-size:42px;font-weight:400;margin:0 0 20px;color:#1d3f8f}mark{background:#ffe95a}.stamp{position:absolute;right:80px;bottom:110px;width:210px;height:120px;background:#c8372d}
  .light{position:absolute;inset:0;background:linear-gradient(105deg,#fff0d0 10%,#d9c6a4 45%,#8f8168 95%);mix-blend-mode:multiply}</style>
  <div class="table"><main><h1>Rental agreement</h1><p>This agreement starts on 1 January 2027 and ends after twelve months. The tenant pays <mark>RM 1,450.00</mark> before the seventh day of each month.</p>
  <p>The owner repairs the roof, the water pipes and the electric cables. The tenant keeps the garden clean.</p><p>Invoice number INV-20417</p><div class="stamp"></div></main><div class="light"></div></div>`);
await page.evaluate(() => document.fonts.ready);
writeFileSync('tests/fixtures/images/paper-photo.jpg', await page.screenshot({ type: 'jpeg', quality: 80 }));
await browser.close();
