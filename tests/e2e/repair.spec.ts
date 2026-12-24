import { expectSound, tags } from '../check.ts';
import { USER_PASSWORD } from '../fixtures/make.ts';
import { expect, pdf, test } from './app.ts';

const note = 'File: ';

test('a file without its end: the pages that are left are saved', async ({ app }) => {
  await app.open('repair', pdf('cut-long'));
  await expect(app.page.getByText('1 file, 145 pages')).toBeVisible();
  await app.run('Repair');
  await expect(app.page.getByText(`${note}cut-long.pdf, 95 pages`)).toBeVisible();
  await expect(app.page.getByText('Some pages are lost')).toBeVisible();
  const { name, bytes } = await app.file();
  expect(name).toBe('cut-long repaired.pdf');
  expect(tags(await expectSound(bytes))).toEqual(Array.from({ length: 145 }, (_, i) => `LONG-${i + 1}`));
});

test('says which pages are not complete', async ({ app }) => {
  await app.open('repair', pdf('damaged'));
  await app.run('Repair');
  await expect(app.page.getByText(`${note}damaged.pdf, 2 pages`)).toBeVisible();
  await expect(app.page.getByText('Some pages are not complete')).toBeVisible();
  await expect(app.page.getByText(`${note}damaged.pdf, Pages: `)).toBeVisible();
  expect(tags(await expectSound((await app.file()).bytes)).slice(0, 2)).toEqual(['SMALL-1', 'SMALL-2']);
});

test('several files: each one gets its own answer', async ({ app }) => {
  await app.open('repair', pdf('small'), pdf('wrong-table'), pdf('cut-chinese'), pdf('cut-form'), pdf('spoiled'), pdf('locked-wrong-table'));
  await app.page.getByLabel('Password').fill(USER_PASSWORD);
  await app.button('Open file').click();
  await app.run('Repair');
  for (const [title, file] of [
    ['This file has no fault', 'small.pdf'], ['The file is repaired', 'wrong-table.pdf'], ['The file is repaired', 'cut-chinese.pdf'], ['The file is repaired', 'cut-form.pdf'], ['Some pages are not complete', 'spoiled.pdf, Pages: '],
    ['The file is repaired', 'locked-wrong-table.pdf'], ['The new file has no password', 'locked-wrong-table.pdf'],
  ]) await expect(app.page.locator('p.note').filter({ hasText: title }).filter({ hasText: `${note}${file}` })).toBeVisible();
  const { files } = await app.zip();
  const small = ['SMALL-1', 'SMALL-2', 'SMALL-3', 'SMALL-4', 'SMALL-5'];
  expect(tags(await expectSound(files['small repaired.pdf']!))).toEqual(small);
  expect(tags(await expectSound(files['wrong-table repaired.pdf']!))).toEqual(small);
  expect(tags(await expectSound(files['locked-wrong-table repaired.pdf']!))).toEqual(small);
  expect((await expectSound(files['cut-chinese repaired.pdf']!)).text.join(' ')).toContain('合同');
  expect(tags(await expectSound(files['cut-form repaired.pdf']!))).toEqual(['FORM-1', 'FORM-2']);
  expect((await expectSound(files['spoiled repaired.pdf']!)).sizes).toHaveLength(9);
});

test('the home page leads from a damaged file to Repair', async ({ app }) => {
  await app.open('merge', pdf('damaged'));
  await expect(app.page.getByText('Open it with Repair PDF to save them')).toBeVisible();
  await expect(app.button(/^Merge/).last()).toBeDisabled();
  await app.open('');
  await app.page.locator('.hero-problem').getByRole('button', { name: 'Repair PDF' }).click();
  await expect(app.page.getByText('1 file, 3 pages')).toBeVisible();
});

test('nothing is left: the tool says so', async ({ app }) => {
  await app.open('repair', pdf('notes.txt'));
  await expect(app.page.getByText('OwnPDF cannot read this type of file')).toBeVisible();
  await expect(app.button('Repair').last()).toBeDisabled();
});
