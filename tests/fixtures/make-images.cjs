/* Makes the small sample images once. They are in the repository, so tests do not need this script.
   Run: node tests/fixtures/make-images.cjs */
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('@playwright/test');
const UTIF = require('utif2');

const out = (name, bytes) => writeFileSync(join(__dirname, 'images', name), bytes);

/** Adds an EXIF block that says "turn this photo by 90 degrees to the right". */
function withOrientation(jpeg, value) {
  const exif = Buffer.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0]);
  return Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const draw = (width, height, type, clear) => page.evaluate(async ([w, h, kind, transparent]) => {
    const canvas = new OffscreenCanvas(w, h);
    const c = canvas.getContext('2d');
    if (!transparent) { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); }
    // Red upper left, green upper right, blue lower left: this shows every turn and mirror.
    for (const [color, x, y] of [['#ff0000', 0, 0], ['#00ff00', w / 2, 0], ['#0000ff', 0, h / 2]]) { c.fillStyle = color; c.fillRect(x, y, w / 2, h / 2); }
    return [...new Uint8Array(await (await canvas.convertToBlob({ type: kind, quality: 0.95 })).arrayBuffer())];
  }, [width, height, type, clear]).then((bytes) => Buffer.from(bytes));
  const jpeg = await draw(400, 200, 'image/jpeg', false);
  out('photo.jpg', jpeg);
  out('phone-photo.jpg', withOrientation(jpeg, 6));
  out('clear.png', await draw(200, 300, 'image/png', true));
  out('picture.webp', await draw(300, 300, 'image/webp', false));
  await browser.close();

  const pixels = (w, h) => {
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const left = x < w / 2; const top = y < h / 2;
      data.set(top ? (left ? [255, 0, 0, 255] : [0, 255, 0, 255]) : (left ? [0, 0, 255, 255] : [255, 255, 255, 255]), (y * w + x) * 4);
    }
    return data;
  };
  out('scan.tif', Buffer.from(UTIF.encodeImage(pixels(100, 140).buffer, 100, 140)));
  const [w, h] = [60, 40];
  const bmp = Buffer.alloc(54 + w * h * 4);
  bmp.write('BM'); bmp.writeUInt32LE(bmp.length, 2); bmp.writeUInt32LE(54, 10); bmp.writeUInt32LE(40, 14); bmp.writeInt32LE(w, 18); bmp.writeInt32LE(-h, 22); bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(32, 28);
  const rgba = pixels(w, h);
  for (let i = 0; i < rgba.length; i += 4) bmp.set([rgba[i + 2], rgba[i + 1], rgba[i], 255], 54 + i);
  out('drawing.bmp', bmp);
  // The smallest GIF: one red pixel.
  out('dot.gif', Buffer.from('R0lGODlhAQABAIAAAP8AAAAAACwAAAAAAQABAAACAkQBADs=', 'base64'));
})();
