import { annotations, colorsAt, expectSound, rawText, tags } from '../check.ts';
import { OWNER_PASSWORD, USER_PASSWORD } from '../fixtures/make.ts';
import { qpdf } from '../qpdf.ts';
import { expect, pdf, test } from './app.ts';

/** What qpdf says about the protection of a file. */
const protection = async (bytes: Uint8Array, password: string): Promise<string> => (await qpdf({ 'in.pdf': bytes }, [`--password=${password}`, '--show-encryption', 'in.pdf'])).text;

test('protect: a password in any script, with 256-bit AES', async ({ app }) => {
  await app.open('protect', pdf('small'));
  await expect(app.button('Protect')).toBeDisabled();
  await app.page.getByLabel('Password', { exact: true }).fill('密码 é 1');
  await app.page.getByLabel('Repeat the password').fill('密码 é');
  await expect(app.page.getByText('The two passwords are different')).toBeVisible();
  await app.page.getByLabel('Repeat the password').fill('密码 é 1');
  await app.run('Protect');
  await expect(app.page.getByText('The new file has no password')).toHaveCount(0);
  const { name, bytes } = await app.file();
  expect(name).toBe('small protected.pdf');
  expect((await expectSound(bytes, '密码 é 1')).text).toHaveLength(5);
  expect(await protection(bytes, '密码 é 1')).toContain('AESv3');
  expect((await qpdf({ 'in.pdf': bytes }, ['--check', 'in.pdf'])).text).toContain('invalid password');
  // The next tool gets the password from this result, so it does not ask again.
  await app.button('Merge').click();
  await expect(app.page.getByText('1 file, 5 pages')).toBeVisible();
});

test('protect: limits for readers, and the owner password lifts them', async ({ app }) => {
  await app.open('protect', pdf('small'), pdf('other'));
  await app.page.getByLabel('Ask for a password to open the file').uncheck();
  await app.page.getByLabel(/Limit what readers can do/).check();
  await app.page.getByLabel('Owner password', { exact: true }).fill('boss');
  await app.page.getByLabel('Allow printing').uncheck();
  await app.run('Protect');
  const files = Object.values((await app.zip()).files);
  expect(files).toHaveLength(2);
  const report = await protection(files[0]!, '');
  for (const line of ['print low resolution: not allowed', 'extract for any purpose: not allowed', 'modify anything: not allowed']) expect(report).toContain(line);
  expect(await protection(files[0]!, 'boss')).toContain('Supplied password is owner password');
  expect(tags(await expectSound(files[0]!))[0]).toBe('SMALL-1');
});

test('unlock: with the open password, with the owner password, and not without need', async ({ app }) => {
  await app.open('unlock', pdf('small'));
  await expect(app.page.getByText('None of these files has a password or limits')).toBeVisible();
  await expect(app.button('Remove the password')).toBeDisabled();
  await app.add(pdf('locked'));
  await app.page.getByLabel('Password').fill(USER_PASSWORD);
  await app.button('Open file').click();
  await app.add(pdf('restricted'));
  await app.page.getByLabel('Owner password').fill(OWNER_PASSWORD);
  await app.button('Open file').click();
  await app.run('Remove the password');
  await expect(app.page.getByText('The new file has no password')).toHaveCount(0);
  const { files } = await app.zip();
  expect(Object.keys(files).sort()).toEqual(['locked unlocked.pdf', 'restricted unlocked.pdf']);
  for (const bytes of Object.values(files)) {
    await expectSound(bytes);
    expect(await protection(bytes, '')).toContain('File is not encrypted');
  }
});

test('unlock: a damaged file with a password', async ({ app }) => {
  await app.open('unlock', pdf('locked-wrong-table'));
  await app.page.getByLabel('Password').fill(USER_PASSWORD);
  await app.button('Open file').click();
  await app.run('Remove the password');
  await expect(app.page.getByText('A damaged file was rebuilt')).toBeVisible();
  expect((await expectSound((await app.file()).bytes)).text).toHaveLength(5);
});

test('flatten: answers become text and links stay', async ({ app }) => {
  await app.open('flatten', pdf('form'));
  await app.run('Flatten');
  const { bytes } = await app.file();
  const facts = await expectSound(bytes);
  const raw = await rawText(bytes);
  expect(facts.text[0]).toContain('Filled value');
  expect(raw).not.toContain('/AcroForm');
  expect(raw).toContain('https://example.com/');
});

test('flatten: pages become pictures', async ({ app }) => {
  await app.open('flatten', pdf('mixed'));
  await app.page.getByLabel(/The whole page/).check();
  await app.page.getByLabel('Sharpness').selectOption('100');
  await app.run('Flatten');
  const facts = await expectSound((await app.file()).bytes);
  expect(facts.text).toEqual(['', '', '', '']);
  expect(facts.sizes[1]).toEqual([1191, 842]);
  expect(facts.sizes[3]).toEqual([300, 500]);
});

test('flatten as pictures keeps the page upright', async ({ app }) => {
  await app.open('flatten', pdf('boxes'));
  await app.page.getByLabel(/The whole page/).check();
  await app.run('Flatten');
  const { bytes } = await app.file();
  const near = 0.03;
  for (const page of [1, 2, 3, 4, 5]) expect(await colorsAt(bytes, page, [[near, near], [1 - near, near], [1 - near, 1 - near], [near, 1 - near]]), `page ${page}`).toEqual(['red', 'green', 'dark', 'blue']);
});

test('flatten: comments that have no look of their own do not get lost', async ({ app }) => {
  await app.open('flatten', pdf('comments'));
  await app.run('Flatten');
  const { bytes } = await app.file();
  await expectSound(bytes);
  const height = 841.89;
  expect(await colorsAt(bytes, 1, [[350 / 595, 1 - 350 / height], [100 / 595, 1 - 315 / height]])).toEqual(['blue', 'red']);
  // A sticky note without its own icon stays a comment, so its words are not lost.
  expect((await annotations(bytes)).flat().map((entry) => [entry.type, entry.contents])).toEqual([['Text', 'Look here']]);
});
