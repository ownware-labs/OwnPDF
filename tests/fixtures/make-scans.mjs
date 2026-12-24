/** Makes scans.pdf: text pages as pictures, as a scanner makes them. Run it from the root: node tests/fixtures/make-scans.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, degrees } from '@cantoo/pdf-lib';
import { chromium } from '@playwright/test';

const [WIDTH, HEIGHT] = [595, 842];
const url = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const latin = url('node_modules/@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf', 'font/ttf');
const chinese = url('node_modules/@embedpdf/fonts-sc/fonts/NotoSansHans-Regular.otf', 'font/otf');
const LETTER = `<h1>Rental agreement</h1><p>This agreement starts on 1 January 2027 and ends after twelve months. The tenant pays RM 1,450.00 before the seventh day of each month.</p>
  <p>The owner repairs the roof, the water pipes and the electric cables. The tenant keeps the garden clean and tells the owner about any damage without delay.</p><p>Invoice number INV-20417</p>`;
const MALAY = `<h1>Perjanjian sewa rumah</h1><p>Perjanjian ini bermula pada 1 Januari 2027 dan tamat selepas dua belas bulan. Penyewa hendaklah membayar sewa sebelum hari ketujuh setiap bulan.</p>
  <p>Tuan rumah bertanggungjawab membaiki bumbung, paip air dan pendawaian elektrik. Penyewa mesti menjaga kebersihan halaman.</p>`;
const CHINESE = '<h1>房屋租赁合同</h1><p>本合同自二〇二七年一月一日起生效，有效期为十二个月。承租人应当在每月七日之前支付租金。</p><p>出租人负责维修屋顶、水管和电线。承租人应当保持花园清洁。</p>';
const STREET = '<h1>PARKING ONLY</h1><p>Monday to Friday</p>';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 150 / 72 });

/** Draws the text, turns it, and adds the grey paper and the spots of a scanner. */
async function scan(html, { turn = 0, tilt = 0, height = HEIGHT, quality = 0.5 } = {}) {
  await page.setViewportSize({ width: WIDTH, height });
  await page.setContent(`<style>@font-face{font-family:L;src:url(${latin})}@font-face{font-family:C;src:url(${chinese})}
    body{margin:0;padding:60px;font:13px/1.6 L,C;color:#222;background:#fff}h1{font-size:24px;font-weight:400}</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  const clean = (await page.screenshot()).toString('base64');
  const jpeg = await page.evaluate(async ({ clean: source, turn: quarter, tilt: angle, quality: q }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = quarter % 180 ? [image.height, image.width] : [image.width, image.height];
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(((quarter + angle) * Math.PI) / 180);
    context.drawImage(image, -image.width / 2, -image.height / 2);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    let seed = 7;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const noise = (seed >> 16) % 8;
      const spot = (seed >> 8) % 40_000 === 0 ? 120 : 0;
      for (let c = 0; c < 3; c += 1) pixels.data[i + c] = Math.max(0, pixels.data[i + c] - noise - spot);
    }
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/jpeg', q);
  }, { clean, turn, tilt, quality });
  return Buffer.from(jpeg.split(',')[1], 'base64');
}

const pdf = await PDFDocument.create();
const full = async (bytes, width = WIDTH, height = HEIGHT) => {
  const sheet = pdf.addPage([width, height]);
  sheet.drawImage(await pdf.embedJpg(bytes), { x: 0, y: 0, width, height });
  return sheet;
};
await full(await scan(LETTER, { tilt: 0.8 }));
await full(await scan(CHINESE));
// This page lies on its side, and the next one stands on its head.
await full(await scan(LETTER, { turn: 90 }), HEIGHT, WIDTH);
await full(await scan(MALAY, { turn: 180 }));
// The picture lies on its side, but the page turns it back. A part of the page is cut off.
const turned = await full(await scan(LETTER, { turn: 270 }), HEIGHT, WIDTH);
turned.setRotation(degrees(90));
turned.setCropBox(20, 30, HEIGHT - 40, WIDTH - 50);
await full(await scan(''));
const mixed = pdf.addPage([WIDTH, HEIGHT]);
mixed.drawText('This line is real text.', { x: 60, y: 740, size: 14, font: await pdf.embedFont(StandardFonts.Helvetica) });
mixed.drawImage(await pdf.embedJpg(await scan(STREET, { height: 240 })), { x: 60, y: 420, width: 400, height: (400 * 240) / WIDTH });
const bytes = await pdf.save();
writeFileSync('tests/fixtures/scans/scans.pdf', bytes);
await browser.close();
console.log('scans.pdf', bytes.length);
