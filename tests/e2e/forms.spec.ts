import { annotations, expectSound, pageDictionaries } from '../check.ts';
import { expect, pdf, test } from './app.ts';

test('fill in a form: every kind of field', async ({ app }) => {
  const { page } = app;
  await app.open('fill-forms', pdf('questions'));
  await expect(page.getByText('0 of 8 fields changed')).toBeVisible();
  await expect(page.getByText('Fields are on page 1-2.')).toBeVisible();
  await page.getByLabel('person.name').fill('Mei 李');
  await page.getByLabel('notes').fill('First line\n第二行 with some more words that need a second line in this small field');
  await page.getByLabel('agree').check();
  await page.getByLabel('size 2').check();
  await page.getByLabel('country').selectOption('日本');
  await page.getByLabel('days').selectOption(['Mon', 'Wed']);
  await expect(page.getByLabel('fixed', { exact: true })).toBeDisabled();
  await app.button('Next page').click();
  await page.getByLabel('code').fill('12345');
  await app.button('Save the answers').click();
  await expect(page.getByRole('alert')).toContainText('An answer is longer than its field allows');
  await page.getByLabel('code').fill('1234');
  await app.run('Save the answers');
  const { bytes } = await app.file();
  await expectSound(bytes);
  const values = Object.fromEntries((await annotations(bytes)).flat().map((field) => [field.name, field.value]));
  expect(values).toMatchObject({ 'person.name': 'Mei 李', country: ['日本'], days: ['Mon', 'Wed'], fixed: 'Do not change', code: '1234', agree: 'Yes' });
  expect(String(values.notes)).toContain('第二行');
  expect(values.size).not.toBe('Off');
});

test('fill in a form: fixed answers are text on the page', async ({ app }) => {
  await app.open('fill-forms', pdf('form'));
  await expect(app.page.getByLabel('name', { exact: true })).toHaveValue('Filled value');
  await expect(app.button('Save the answers')).toBeDisabled();
  await app.page.getByLabel('name', { exact: true }).fill('新的答案');
  await app.page.getByLabel(/Make the answers fixed/).check();
  await app.run('Save the answers');
  const { bytes } = await app.file();
  const { text } = await expectSound(bytes);
  expect(text[0]!.replaceAll(' ', '')).toContain('新的答案');
  expect(text[0]).not.toContain('Filled value');
  expect((await annotations(bytes)).flat().filter((entry) => entry.type === 'Tx')).toEqual([]);
});

test('fill in a form: a file without fields says so', async ({ app }) => {
  await app.open('fill-forms', pdf('small'));
  await expect(app.page.getByText('This file has no fields to fill in')).toBeVisible();
  await expect(app.button('Save the answers')).toBeDisabled();
});

test('crop: all pages by numbers, and one page by hand', async ({ app }) => {
  const { page } = app;
  await app.open('crop', pdf('small'));
  await expect(app.button('Crop')).toBeDisabled();
  await page.getByLabel('Top', { exact: true }).fill('20');
  await page.getByLabel('Left', { exact: true }).fill('10');
  await app.run('Crop');
  const all = await expectSound((await app.file()).bytes);
  expect(all.sizes).toEqual(Array.from({ length: 5 }, () => [567, 785]));
  await app.button('Back to the pages').click();
  await page.getByLabel('Each page on its own').check();
  await app.button('Next page').click();
  const sheet = (await page.locator('.page-sheet').boundingBox())!;
  await page.mouse.move(sheet.x + sheet.width * 0.25, sheet.y + sheet.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(sheet.x + sheet.width * 0.75, sheet.y + sheet.height * 0.75, { steps: 5 });
  await page.mouse.up();
  await app.run('Crop');
  const { sizes } = await expectSound((await app.file()).bytes);
  expect(sizes[0]).toEqual([595, 842]);
  expect(Math.abs(sizes[1]![0] - 298)).toBeLessThan(3);
  expect(Math.abs(sizes[1]![1] - 421)).toBeLessThan(3);
});

test('crop: turned pages, and the keyboard', async ({ app }) => {
  const { page } = app;
  await app.open('crop', pdf('boxes'));
  const handle = page.getByRole('button', { name: 'Left edge' });
  for (let i = 0; i < 12; i += 1) await handle.press('Shift+ArrowRight');
  await app.run('Crop');
  const pages = await pageDictionaries((await app.file()).bytes);
  // 120 of 600 points go away on the left side of each page, as it is seen.
  expect(pages[0]!['/CropBox']).toEqual([120, 0, 600, 800]);
  expect(pages[1]!['/CropBox']).toEqual([80, 250, 500, 650]);
  expect(pages[2]!['/CropBox']).toEqual([0, 0, 480, 800]);
  expect(pages[3]!['/CropBox']).toEqual([50, 0, 600, 640]);
});

test('create a form: fields that are already in the file stay', async ({ app }) => {
  const { page } = app;
  await app.open('create-forms', pdf('questions'));
  await page.locator('.palette').getByRole('button', { name: 'Text field' }).click();
  const { width } = (await page.locator('.surface').boundingBox())!;
  await page.locator('.surface').click({ position: { x: width * 0.7, y: width * 0.14 } });
  await page.getByLabel('Field name').fill('notes');
  await app.run('Save the form');
  const { bytes } = await app.file();
  await expectSound(bytes);
  const names = (await annotations(bytes)).flat().map((field) => field.name);
  expect(names).toHaveLength(10);
  expect(new Set(names).size).toBe(9);
  expect(names).toEqual(expect.arrayContaining(['person.name', 'notes', 'agree', 'size', 'country', 'days', 'fixed', 'code']));
});

test('fill in a form: another file brings its own fields', async ({ app }) => {
  await app.open('fill-forms', pdf('questions'));
  await app.page.getByLabel('person.name').fill('Mei');
  await expect(app.page.getByText('1 of 8 fields changed')).toBeVisible();
  await app.add(pdf('form'));
  await expect(app.page.getByText('0 of 1 fields changed')).toBeVisible();
  await expect(app.page.getByLabel('name', { exact: true })).toHaveValue('Filled value');
});
