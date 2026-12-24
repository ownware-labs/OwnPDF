import { readFileSync, writeFileSync } from 'node:fs';
import { colorsAt, expectSound, rawText } from '../check.ts';
import { expect, pdf, test } from './app.ts';

test('compress: pictures shrink, text stays text, and the page shows both sizes', async ({ app }) => {
  const original = readFileSync(pdf('heavy')).length;
  const sizes: number[] = [];
  await app.open('compress', pdf('heavy'));
  for (const level of [/A little/, /Recommended/, /As small as possible/]) {
    await app.page.getByLabel(level).check();
    await app.run('Compress');
    const { bytes } = await app.file();
    const facts = await expectSound(bytes);
    expect(facts.text[0]).toContain('HEAVY-1');
    expect(facts.text[0]).toContain('Line 12 of page 1');
    sizes.push(bytes.length);
    await expect(app.page.getByText(/was .* smaller/)).toBeVisible();
    await app.button('Back to the pages').click();
  }
  expect(sizes[0]).toBeLessThan(original / 4);
  expect(sizes[1]).toBeLessThan(sizes[0]!);
  expect(sizes[2]).toBeLessThan(sizes[1]!);
});

test('compress: the largest use of a picture decides its new size', async ({ app }) => {
  await app.open('compress', pdf('heavy'));
  await app.run('Compress');
  // 300 points at 150 dpi are 625 pixels. On page 2 the same picture is half as large.
  expect(await rawText((await app.file()).bytes)).toMatch(/\/Width 625\b/);
});

test('compress: a size that the user chooses', async ({ app }) => {
  await app.open('compress', pdf('heavy'));
  await app.page.getByLabel(/Below a size that I choose/).check();
  await app.page.getByLabel('Largest size in MB').fill('0.08');
  await app.run('Compress');
  const { bytes } = await app.file();
  expect(bytes.length).toBeLessThanOrEqual(80_000);
  // The gentlest step under the limit wins, so the file is not much smaller than allowed.
  expect(bytes.length).toBeGreaterThan(40_000);
  await expectSound(bytes);
  await app.button('Back to the pages').click();
  await app.page.getByLabel('Largest size in MB').fill('0.001');
  await app.run('Compress');
  await expect(app.page.getByText('The file is still larger than your limit')).toBeVisible();
});

test('compress: a file that is small already stays the same', async ({ app }, info) => {
  await app.open('compress', pdf('small'));
  await app.run('Compress');
  const { bytes } = await app.file();
  const path = info.outputPath('packed.pdf');
  writeFileSync(path, bytes);
  await app.startAgain();
  await app.add(path);
  await app.run('Compress');
  await expect(app.page.getByText('This file could not be made smaller')).toBeVisible();
  expect(Buffer.from((await app.file()).bytes).equals(bytes)).toBe(true);
});

test('compress: a see-through picture keeps its clear parts', async ({ app }) => {
  await app.open('compress', pdf('scanned'));
  await app.page.getByLabel(/As small as possible/).check();
  await app.run('Compress');
  const { bytes } = await app.file();
  await expectSound(bytes);
  const spots: [number, number][] = [[0.02, 0.35], [0.1, 0.5], [0.3, 0.9], [0.34, 0.4], [0.9, 0.1]];
  expect(await colorsAt(bytes, 3, spots)).toEqual(await colorsAt(new Uint8Array(readFileSync(pdf('scanned'))), 3, spots));
});

test('compress: every way to store colours looks the same after it', async ({ app }) => {
  await app.open('compress', pdf('colours'));
  await app.run('Compress');
  const { bytes } = await app.file();
  await expectSound(bytes);
  const before = new Uint8Array(readFileSync(pdf('colours')));
  const spots: [number, number][] = [[0.35, 0.35], [0.65, 0.35], [0.35, 0.65], [0.65, 0.65], [0.1, 0.1]];
  for (let page = 1; page <= 9; page += 1) expect.soft(await colorsAt(bytes, page, spots), `page ${page}`).toEqual(await colorsAt(before, page, spots));
  expect(bytes.length).toBeLessThan(before.length * 0.8);
});
