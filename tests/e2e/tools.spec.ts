import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { CORNERS, colorsAt, expectSound, rawText, tags } from '../check.ts';
import { expect, image, pdf, test } from './app.ts';

/** Counts the dark pixels in one part of a picture: left, top, width, height. */
const darkPixels = (page: Page, bytes: Uint8Array, box: [number, number, number, number]) => page.evaluate(async ([data, [x, y, width, height]]) => {
  const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, -x, -y);
  return context.getImageData(0, 0, width, height).data.filter((value, i) => i % 4 === 0 && value < 120).length;
}, [Buffer.from(bytes).toString('base64'), box] as const);

test('merge: order, bookmarks and images', async ({ app }) => {
  await app.open('merge', pdf('small'), pdf('other'), image('phone-photo.jpg'));
  await app.button('Move earlier: other.pdf').click();
  await app.page.getByLabel('File name').fill('Final: set');
  await app.run('Merge 3 files');
  const { name, bytes } = await app.file();
  const facts = await expectSound(bytes);
  expect(name).toBe('Final set.pdf');
  expect(tags(facts)).toEqual(['OTHER-1', 'OTHER-2', 'OTHER-3', 'SMALL-1', 'SMALL-2', 'SMALL-3', 'SMALL-4', 'SMALL-5', '']);
  expect(facts.outline).toEqual([['other', 1], ['small', 4], ['phone-photo', 9]]);
  // The photo is stored sideways. Its EXIF note turns it to the right.
  expect(await colorsAt(bytes, 9, CORNERS)).toEqual(['blue', 'red', 'white', 'green']);
});

test('merge: A4 pages and a blank page for double-sided printing', async ({ app }) => {
  await app.open('merge', pdf('other'), pdf('mixed'));
  await app.page.getByLabel('Page size').selectOption({ label: 'Fit every page to A4' });
  await app.page.getByLabel(/Start each file on a right-hand page/).check();
  await app.run('Merge 2 files');
  const { bytes } = await app.file();
  const facts = await expectSound(bytes);
  expect(tags(facts).slice(0, 7)).toEqual(['OTHER-1', 'OTHER-2', 'OTHER-3', '', 'MIXED-1', 'MIXED-2', 'MIXED-3']);
  // The last page has a smaller visible area. Text outside that area stays hidden.
  expect(facts.text[7]).toContain('page 4');
  expect(facts.text[7]).not.toContain('MIXED-4');
  expect(facts.sizes.map((size) => [...size].sort((a, b) => a - b))).toEqual(facts.sizes.map(() => [595, 842]));
  expect(facts.outline).toEqual([['other', 1], ['mixed', 5]]);
});

test('merge: pages view can move, copy, turn and remove pages', async ({ app }) => {
  await app.open('merge', pdf('small'), pdf('other'));
  await app.button('Pages').click();
  await app.button('Page 1').click();
  await app.button('Duplicate').click();
  await app.button('Rotate right').click();
  await app.button('Clear selection').click();
  await app.button('Page 9').click();
  await app.button('Remove').click();
  await app.page.getByRole('listitem').filter({ has: app.button('Page 8') }).dragTo(app.page.getByRole('listitem').filter({ has: app.button('Page 1') }), { targetPosition: { x: 4, y: 40 } });
  await app.run('Merge 2 files');
  const facts = await expectSound((await app.file()).bytes);
  expect(tags(facts)).toEqual(['OTHER-2', 'SMALL-1', 'SMALL-1', 'SMALL-2', 'SMALL-3', 'SMALL-4', 'SMALL-5', 'OTHER-1']);
  expect(facts.sizes[2]).toEqual([842, 595]);
});

test('split: every few pages, ranges and size', async ({ app }) => {
  await app.open('split', pdf('small'));
  await app.page.getByLabel('Cut after every few pages').check();
  await app.page.getByLabel('Pages in each file').fill('2');
  await app.run('Split into 3 files');
  const { name, files } = await app.zip();
  expect(name).toBe('small split.zip');
  expect(Object.keys(files)).toEqual(['small 1-2.pdf', 'small 3-4.pdf', 'small 5.pdf']);

  await app.button('Back to the pages').click();
  await app.page.getByLabel('Take page ranges').check();
  await app.page.getByLabel('Ranges', { exact: true }).fill('4-5, 1');
  await app.page.getByLabel('Put all ranges into one file').check();
  await app.run('Split');
  expect(tags(await expectSound((await app.file()).bytes))).toEqual(['SMALL-4', 'SMALL-5', 'SMALL-1']);
});

test('split by size keeps each file under the limit', async ({ app }) => {
  await app.open('split', pdf('long'));
  await app.page.getByLabel(/Keep each file under a size/).check();
  await app.page.getByLabel('Largest size in MB').fill('0.03');
  await app.run('Split');
  const parts = Object.values((await app.zip()).files);
  expect(parts.length).toBeGreaterThan(1);
  for (const part of parts) expect(part.length).toBeLessThanOrEqual(30_000);
  const all = (await Promise.all(parts.map((bytes) => expectSound(bytes)))).flatMap(tags);
  expect(all).toEqual(Array.from({ length: 240 }, (_, i) => `LONG-${i + 1}`));
});

test('extract: one file for each page', async ({ app }) => {
  await app.open('extract', pdf('small'));
  await app.button('Page 2').click();
  await app.button('Page 4').click({ modifiers: ['Shift'] });
  await expect(app.page.getByLabel('Pages', { exact: true })).toHaveValue('2-4');
  await app.page.getByLabel('One file for each page').check();
  await app.run('Extract 3 pages');
  expect(Object.keys((await app.zip()).files)).toEqual(['small 2.pdf', 'small 3.pdf', 'small 4.pdf']);
});

test('delete: the text of a deleted page is no longer in the file', async ({ app }) => {
  expect(await rawText(new Uint8Array(readFileSync(pdf('small'))))).toContain('page 3 with');
  await app.open('delete', pdf('small'));
  await app.page.getByLabel('Pages', { exact: true }).fill('3');
  await app.run('Delete 1 page');
  const { name, bytes } = await app.file();
  const facts = await expectSound(bytes);
  expect(name).toBe('small shortened.pdf');
  expect(tags(facts)).toEqual(['SMALL-1', 'SMALL-2', 'SMALL-4', 'SMALL-5']);
  expect(facts.title).toBe('SMALL title');
  const raw = await rawText(bytes);
  expect(raw).toContain('page 2 with');
  expect(raw).not.toContain('page 3 with');
});

test('organize: keeps the title and can undo', async ({ app }) => {
  await app.open('organize', pdf('small'));
  await app.button('Page 1').click();
  await app.button('Remove').click();
  await expect(app.page.getByText('1 file, 4 pages')).toBeVisible();
  await app.button('Undo all page changes').click();
  await expect(app.button('Save new order')).toBeDisabled();
  await app.button('Page 5').click();
  for (let i = 0; i < 4; i += 1) await app.button('Move earlier').click();
  await app.run('Save new order');
  const facts = await expectSound((await app.file()).bytes);
  expect(tags(facts)).toEqual(['SMALL-5', 'SMALL-1', 'SMALL-2', 'SMALL-3', 'SMALL-4']);
  expect(facts.title).toBe('SMALL title');
});

test('rotate: whole files and single pages, also when a page is stored sideways', async ({ app }) => {
  await app.open('rotate', pdf('mixed'), pdf('small'));
  await app.button('Rotate right: mixed.pdf').click();
  await app.button('Pages').click();
  await app.button('Page 5, Rotate right').click();
  await app.run('Save rotation');
  const { files } = await app.zip();
  expect(Object.keys(files)).toEqual(['mixed rotated.pdf', 'small rotated.pdf']);
  const mixed = await expectSound(files['mixed rotated.pdf']!);
  expect(mixed.sizes).toEqual([[842, 595], [842, 1191], [468, 227], [500, 300]]);
  const small = await expectSound(files['small rotated.pdf']!);
  expect(small.sizes.slice(0, 2)).toEqual([[842, 595], [595, 842]]);
});

test('images to PDF: every format, the right way up', async ({ app }) => {
  await app.needsPictures();
  await app.open('images-to-pdf', ...['photo.jpg', 'phone-photo.jpg', 'clear.png', 'picture.webp', 'scan.tif', 'drawing.bmp', 'dot.gif'].map(image));
  await app.button('Rotate right: photo.jpg').click();
  await app.run('Make PDF');
  const { bytes } = await app.file();
  const facts = await expectSound(bytes);
  expect(facts.sizes.slice(0, 4)).toEqual([[150, 300], [150, 300], [150, 225], [225, 225]]);
  const upright = ['red', 'green', 'blue', 'white'];
  const turned = ['blue', 'red', 'white', 'green'];
  for (const [page, corners] of [turned, turned, upright, upright, upright, upright].entries()) expect(await colorsAt(bytes, page + 1, CORNERS), `page ${page + 1}`).toEqual(corners);
  // The JPEG data is copied, not compressed a second time.
  const original = readFileSync(image('photo.jpg')).toString('latin1');
  expect(Buffer.from(bytes).toString('latin1')).toContain(original.slice(200, 1500));
});

test('images to PDF: A4 with a margin, one file for each image', async ({ app }) => {
  await app.needsPictures();
  await app.open('images-to-pdf', image('photo.jpg'), image('clear.png'));
  await app.page.getByLabel('Page size').selectOption({ label: 'A4' });
  await app.page.getByLabel('Margin').selectOption({ label: '2 cm' });
  await app.page.getByLabel('One PDF for each image').check();
  await app.run('Make PDF');
  const { files } = await app.zip();
  expect(Object.keys(files)).toEqual(['photo.pdf', 'clear.pdf']);
  expect((await expectSound(files['photo.pdf']!)).sizes).toEqual([[842, 595]]);
  expect(await colorsAt(files['photo.pdf']!, 1, [[0.02, 0.5], [0.2, 0.4]])).toEqual(['white', 'red']);
});

test('PDF to PNG: chosen pages, right size, form values included', async ({ app }) => {
  await app.needsPictures();
  await app.open('pdf-to-images', pdf('form'));
  await app.page.getByLabel(/^PNG/).check();
  await app.page.getByLabel('Resolution').selectOption('300');
  await app.page.getByLabel('Pages', { exact: true }).fill('1');
  await app.run('Make 1 image');
  const { name, bytes } = await app.file();
  expect(name).toBe('form 1.png');
  const view = new DataView(bytes.buffer);
  expect([view.getUint32(16), view.getUint32(20)]).toEqual([2480, 3508]);
  // The filled field is at 60..310 pt from the left and 300..330 pt from the bottom.
  expect(await darkPixels(app.page, bytes, [270, 2143, 1000, 100])).toBeGreaterThan(500);
});

test('PDF to PNG: Chinese text without its font is not lost', async ({ app }) => {
  await app.needsPictures();
  await app.open('pdf-to-images', pdf('chinese-no-font'), pdf('chinese'));
  await app.page.getByLabel(/^PNG/).check();
  await app.page.getByLabel('Resolution').selectOption('96');
  await app.run('Make 3 images');
  const { files } = await app.zip();
  // The words are 60 pt from the left, 700 pt from the bottom and 40 pt high.
  for (const name of ['chinese-no-font.png', 'chinese 1.png']) expect(await darkPixels(app.page, files[name]!, [80, 130, 270, 70]), name).toBeGreaterThan(800);
});

test('extract images: saves each picture once and keeps the original JPG', async ({ app }) => {
  await app.needsPictures();
  await app.open('extract-images', pdf('scanned'));
  await app.run('Save pictures');
  const { files } = await app.zip();
  expect(Object.keys(files)).toEqual(['scanned 1-1.jpg', 'scanned 3-1.png']);
  expect(Buffer.from(files['scanned 1-1.jpg']!).equals(readFileSync(image('photo.jpg')))).toBe(true);
  await app.startAgain();
  await app.add(pdf('small'));
  await app.button('Save pictures').click();
  await expect(app.page.getByRole('alert')).toContainText('No pictures found');
});
