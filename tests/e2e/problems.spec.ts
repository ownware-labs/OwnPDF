import { expectSound, tags } from '../check.ts';
import { OWNER_PASSWORD, USER_PASSWORD } from '../fixtures/make.ts';
import { expect, image, pdf, test } from './app.ts';

test('names each problem and stops until it is solved', async ({ app }) => {
  await app.open('merge', pdf('small'), pdf('damaged'), pdf('empty'), pdf('notes.txt'), pdf('locked'));
  for (const text of ['This file is damaged', 'This file is empty', 'OwnPDF cannot read this type of file', 'This file has a password']) await expect(app.page.getByText(text)).toBeVisible();
  await expect(app.page.getByText('5 files, 4 need attention')).toBeVisible();
  await expect(app.button(/^Merge/).last()).toBeDisabled();
  for (let left = 3; left > 0; left -= 1) await app.button('Remove').first().click();
  await app.page.getByLabel('Password').fill('wrong');
  await app.button('Open file').click();
  await expect(app.page.getByText('That password does not open the file')).toBeVisible();
  await app.page.getByLabel('Password').fill(USER_PASSWORD);
  await app.button('Open file').click();
  await app.run('Merge 2 files');
  await expect(app.page.getByText('The new file has no password')).toBeVisible();
  expect(tags(await expectSound((await app.file()).bytes))).toHaveLength(10);
});

test('a restricted file needs the owner password for a new file, not for reading', async ({ app }) => {
  await app.open('read', pdf('restricted'));
  await expect(app.page.getByText('SMALL-1')).toBeVisible();
  await expect(app.button('Print')).toBeDisabled();
  await app.open('delete');
  await expect(app.page.getByText('The owner restricted this file')).toBeVisible();
  await app.page.getByLabel('Owner password').fill('nope');
  await app.button('Open file').click();
  await expect(app.page.getByText('That password does not open the file')).toBeVisible();
  await app.page.getByLabel(/password/i).fill(OWNER_PASSWORD);
  await app.button('Open file').click();
  await app.button('Page 1').click();
  await app.run('Delete 1 page');
  expect(tags(await expectSound((await app.file()).bytes))).toHaveLength(4);
});

test('a file with a broken index is rebuilt, and the user is told', async ({ app }) => {
  await app.open('merge', pdf('wrong-table'), pdf('locked-wrong-table'), pdf('small'));
  await app.page.getByLabel('Password').fill(USER_PASSWORD);
  await app.button('Open file').click();
  await app.run('Merge 3 files');
  await expect(app.page.getByText('A damaged file was rebuilt')).toHaveCount(2);
  const facts = await expectSound((await app.file()).bytes);
  expect(tags(facts)).toEqual([1, 2, 3].flatMap(() => ['SMALL-1', 'SMALL-2', 'SMALL-3', 'SMALL-4', 'SMALL-5']));
});

test('tools say which files they cannot use', async ({ app }) => {
  await app.open('split', image('photo.jpg'));
  await expect(app.page.getByText('This tool cannot use this type of file')).toBeVisible();
  await app.drop(pdf('small'), pdf('other'));
  await expect(app.page.getByText('This tool takes one file at a time')).toBeVisible();
  await expect(app.page.getByText('1 file, 5 pages')).toBeVisible();
});

test('explains wrong page numbers', async ({ app }) => {
  await app.open('extract', pdf('small'));
  const field = app.page.getByLabel('Pages', { exact: true });
  await field.fill('2-9');
  await expect(app.page.getByText('The file does not have that page')).toBeVisible();
  await expect(app.button(/^Extract/).last()).toBeDisabled();
  await field.fill('x');
  await expect(app.page.getByText('Write page numbers such as 1, 5-8')).toBeVisible();
  await field.fill('2-3');
  await expect(app.button('Extract 2 pages')).toBeEnabled();
});
