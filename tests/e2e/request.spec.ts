import { readFileSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { annotations, colorsAt, expectSound, pageDictionaries, tags } from '../check.ts';
import { qpdf } from '../qpdf.ts';
import { expect, image, pdf, test, type App } from './app.ts';

/** Signature requests: one file goes from the sender to each person, and back. */

test.use({ viewport: { width: 1280, height: 1500 } });

type At = [number, number];
/** Clicks on the open page. The point is a share of its width and height. */
async function click(page: Page, [x, y]: At): Promise<void> {
  const sheet = page.locator('.page-sheet');
  const box = (await sheet.boundingBox())!;
  await sheet.click({ position: { x: x * box.width, y: y * box.height } });
}
async function place(app: App, kind: string, at: At): Promise<void> {
  await app.page.locator('.palette').getByRole('button', { name: kind, exact: true }).click();
  await click(app.page, at);
}
const name = (app: App, number: number, text: string) => app.page.getByLabel(`Name of person ${number}`).fill(text);
async function addPerson(app: App, number: number, text: string): Promise<void> {
  await app.button('Add a person').click();
  await name(app, number, text);
}
/** Runs a tool of this pair. The first title of its result page is the tool's own. */
async function save(app: App, action: string): Promise<{ name: string; bytes: Uint8Array }> {
  await app.run(action);
  return app.file();
}
/** Types a signature into the window that is open. */
async function typeSignature(app: App, text?: string): Promise<void> {
  const dialog = app.page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Type' }).check();
  if (text !== undefined) await dialog.getByLabel('Your name').fill(text);
  await dialog.getByRole('button', { name: 'Put on the page' }).click();
}
/** Gives the file to the next person: a new start, with nothing from before. */
async function handOver(app: App, { name: file, bytes }: { name: string; bytes: Uint8Array }): Promise<void> {
  await app.startAgain();
  await app.open('sign-request');
  await app.page.locator('input[type=file]').setInputFiles([{ name: file, mimeType: 'application/pdf', buffer: Buffer.from(bytes) }]);
  await expect(app.page.getByText(/^1 file, \d+ pages?$/)).toBeVisible();
}
/** The visible places in the file, page by page. */
const stamps = async (bytes: Uint8Array): Promise<string[][]> => (await annotations(bytes)).map((page) => page.filter(({ type }) => type === 'Stamp').map(({ contents }) => contents));
async function dataIn(bytes: Uint8Array): Promise<{ people: { name: string; signed: string | null }[]; places: { page: number; x: number; y: number; width: number; height: number }[] } | null> {
  const { code, out } = await qpdf({ 'in.pdf': bytes }, ['in.pdf', '--qdf', '--object-streams=disable', '--stream-data=uncompress', 'out.pdf']);
  expect(code).toBe(0);
  const found = /\{"format":"ownpdf-request".*\}/.exec(new TextDecoder().decode(out!));
  return found ? JSON.parse(found[0]) : null;
}
/** The entries of the document itself, such as the list of attached files. */
async function catalog(bytes: Uint8Array): Promise<Record<string, unknown>> {
  const { text } = await qpdf({ 'in.pdf': bytes }, ['in.pdf', '--json=2', '--json-key=qpdf']);
  const objects = JSON.parse(text).qpdf[1];
  return objects[`obj:${objects.trailer.value['/Root']}`].value;
}
const plain = (text: string) => text.replaceAll(/\s/g, '');

test('two people sign one after the other, in any order', async ({ app }) => {
  const { page } = app;
  await app.open('request-signatures', pdf('small'));
  await expect(app.button('Make the request')).toBeDisabled();
  await name(app, 1, 'Aminah Yusof');
  await expect(page.getByText('Give each person a place to sign')).toBeVisible();
  await place(app, 'Signature', [0.3, 0.7]);
  await place(app, 'Name', [0.3, 0.76]);
  await place(app, 'Date', [0.3, 0.8]);
  await place(app, 'Check box', [0.1, 0.65]);
  await page.getByLabel('What to write here (optional)').fill('I have read all pages');
  await addPerson(app, 2, '陈伟');
  await app.button('Next page').click();
  await place(app, 'Signature', [0.7, 0.7]);
  await place(app, 'Initials', [0.9, 0.9]);
  await place(app, 'Text', [0.7, 0.76]);
  await page.getByLabel('What to write here (optional)').fill('Job title');
  await page.getByLabel('Message (optional)').fill('Please sign before Friday.');
  const request = await save(app, 'Make the request');
  await expect(page.getByText('Next: Aminah Yusof, 陈伟')).toBeVisible();
  expect(request.name).toBe('small to sign.pdf');
  expect(tags(await expectSound(request.bytes))).toEqual(['SMALL-1', 'SMALL-2', 'SMALL-3', 'SMALL-4', 'SMALL-5']);
  expect(await stamps(request.bytes)).toEqual([['Signature: Aminah Yusof', 'Name: Aminah Yusof', 'Date: Aminah Yusof', 'I have read all pages: Aminah Yusof'], ['Signature: 陈伟', 'Initials: 陈伟', 'Job title: 陈伟'], [], [], []]);

  // Attached files would otherwise open a side panel in some PDF programs.
  expect(await catalog(request.bytes)).toMatchObject({ '/PageMode': '/UseNone', '/Names': expect.anything() });

  // The second person signs first.
  await handOver(app, request);
  await expect(page.getByText('Please sign before Friday.')).toBeVisible();
  await expect(page.getByText('Choose your name')).toBeVisible();
  await expect(page.locator('.ask, .answer')).toHaveCount(0);
  await page.locator('.guide').getByRole('button', { name: '陈伟' }).click();
  // The page with the first place of this person opens.
  await expect(page.getByLabel('Page', { exact: true })).toHaveValue('2');
  await expect(page.getByText('0 of 3 filled')).toBeVisible();
  await app.button('Sign here').click();
  await typeSignature(app);
  await expect(app.button('Save the signed file')).toBeDisabled();
  await app.button('Initials').click();
  await typeSignature(app, 'CW');
  await page.getByRole('textbox', { name: 'Job title' }).fill('Director 总监');
  await expect(page.getByText('3 of 3 filled')).toBeVisible();
  await expect(app.button('Next place')).toBeDisabled();
  const half = await save(app, 'Save the signed file');
  await expect(page.getByText('Next: Aminah Yusof')).toBeVisible();
  expect(half.name).toBe('small signed 1 of 2.pdf');
  expect(await stamps(half.bytes)).toEqual([['Signature: Aminah Yusof', 'Name: Aminah Yusof', 'Date: Aminah Yusof', 'I have read all pages: Aminah Yusof'], [], [], [], []]);
  const between = (await dataIn(half.bytes))!;
  expect(between.people.map((person) => [person.name, person.signed?.slice(0, 2) ?? null])).toEqual([['Aminah Yusof', null], ['陈伟', '20']]);
  expect(between.places).toHaveLength(4);
  const facts = await expectSound(half.bytes);
  expect(plain(facts.text[1]!)).toContain('陈伟');
  expect(plain(facts.text[1]!)).toContain('Director总监');
  expect(plain(facts.text[1]!)).toContain('CW');

  // Only one person is left, so there is nothing to choose.
  await handOver(app, half);
  await expect(page.getByRole('radio', { name: /Aminah Yusof/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /陈伟/ })).toBeDisabled();
  await expect(page.getByText(/^Signed on 20\d\d-/)).toBeVisible();
  await page.getByRole('checkbox', { name: 'I have read all pages' }).check();
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Aminah Yusof');
  await app.button('Sign here').click();
  await typeSignature(app);
  const done = await save(app, 'Save the signed file');
  await expect(page.getByText('Everybody has signed')).toBeVisible();
  expect(done.name).toBe('small signed.pdf');
  expect(await stamps(done.bytes)).toEqual([[], [], [], [], []]);
  expect(await dataIn(done.bytes)).toBeNull();
  expect(new TextDecoder('latin1').decode(done.bytes)).not.toContain('ownpdf-request');
  expect(await catalog(done.bytes)).not.toHaveProperty('/Names');
  const last = await expectSound(done.bytes);
  expect(tags(last)).toEqual(['SMALL-1', 'SMALL-2', 'SMALL-3', 'SMALL-4', 'SMALL-5']);
  expect(last.text[0]!.match(/Aminah Yusof/g)).toHaveLength(2);
  expect(last.text[0]).toContain(new Date().getFullYear().toString());
  expect(plain(last.text[1]!)).toContain('Director总监');
});

test('a fixed order: only the next person can sign', async ({ app }) => {
  const { page } = app;
  await app.open('request-signatures', pdf('one'));
  await name(app, 1, 'Ravi');
  await place(app, 'Signature', [0.3, 0.5]);
  await addPerson(app, 2, 'Mei');
  await place(app, 'Signature', [0.7, 0.5]);
  await page.getByLabel('They sign in this order').check();
  await app.button('Move earlier: Mei').click();
  const request = await save(app, 'Make the request');
  await expect(page.getByText('Next: Mei')).toBeVisible();

  await handOver(app, request);
  await expect(page.getByRole('radio', { name: /Mei/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /Ravi/ })).toBeDisabled();
  await expect(page.getByText('Signs later')).toBeVisible();
  await expect(app.button('Sign here')).toHaveCount(1);
  await app.button('Sign here').click();
  await typeSignature(app);
  const half = await save(app, 'Save the signed file');
  await expect(page.getByText('Next: Ravi')).toBeVisible();
  await handOver(app, half);
  await expect(page.getByRole('radio', { name: /Ravi/ })).toBeChecked();
});

test('the places stay where the sender put them on turned pages', async ({ app }) => {
  const { page } = app;
  await app.open('request-signatures', pdf('boxes'));
  await name(app, 1, 'Ravi');
  await place(app, 'Signature', [0.5, 0.5]);
  await app.button('Put on every page').click();
  const request = await save(app, 'Make the request');
  expect((await stamps(request.bytes)).map((list) => list.length)).toEqual([1, 1, 1, 1, 1]);
  const { places } = (await dataIn(request.bytes))!;
  await handOver(app, request);
  await app.button('Sign here').click();
  await page.getByRole('radio', { name: 'Picture' }).check();
  const chooser = page.waitForEvent('filechooser');
  await app.button('Choose a picture').click();
  await (await chooser).setFiles(image('photo.jpg'));
  await expect(page.getByText('1 of 5 filled')).toBeVisible();
  // The next places get the same signature with one click each.
  for (let filled = 2; filled <= 5; filled += 1) {
    await app.button('Next place').click();
    await expect(app.button('Sign here')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText(`${filled} of 5 filled`)).toBeVisible();
  }
  const { bytes } = await save(app, 'Save the signed file');
  const { sizes } = await expectSound(bytes);
  const units = (await pageDictionaries(bytes)).map((entry) => Number(entry['/UserUnit'] ?? 1));
  const near = 0.02;
  for (const [i, size] of sizes.entries()) {
    const [width, height] = [size[0] / units[i]!, size[1] / units[i]!];
    const corners = await colorsAt(bytes, i + 1, [[near, near], [1 - near, near], [1 - near, 1 - near], [near, 1 - near]]);
    expect(corners, `corners of page ${i + 1}`).toEqual(['red', 'green', 'dark', 'blue']);
    // The picture has the same four corners, but the last one is white. It lies upright in the middle of its place.
    const spot = places.find((entry) => entry.page === i + 1)!;
    const at = (right: number, down: number): At => [(spot.x + spot.width / 2 + right) / width, (spot.y + spot.height / 2 + down) / height];
    const picture = await colorsAt(bytes, i + 1, [at(-12, -7), at(12, -7), at(12, 7), at(-12, 7)]);
    expect(picture, `picture on page ${i + 1}`).toEqual(['red', 'green', 'white', 'blue']);
  }
});

test('people: rename, remove with their places, undo', async ({ app }) => {
  const { page } = app;
  const marks = page.locator('.surface .mark');
  await app.open('request-signatures', pdf('small'));
  await name(app, 1, 'Ravi');
  await place(app, 'Signature', [0.3, 0.5]);
  await addPerson(app, 2, 'Ravi');
  await place(app, 'Signature', [0.7, 0.5]);
  await expect(page.getByText('Two people have the same name')).toBeVisible();
  await name(app, 2, 'Mei');
  await expect(page.getByRole('button', { name: 'Signature: Mei' })).toBeVisible();
  await page.getByLabel('Who fills it in').selectOption('Ravi');
  await expect(page.getByRole('button', { name: 'Signature: Ravi' })).toHaveCount(2);
  await expect(app.button('Make the request')).toBeDisabled();
  await app.button('Undo').click();
  await expect(page.getByRole('button', { name: 'Signature: Mei' })).toBeVisible();
  await app.button('Remove: Mei').click();
  await expect(marks).toHaveCount(1);
  await app.button('Undo').click();
  await app.button('Undo').click();
  await expect(page.getByRole('button', { name: 'Signature: Mei' })).toHaveCount(0);
});

test('required places, and answers that go away again', async ({ app }) => {
  const { page } = app;
  await app.open('request-signatures', pdf('small'));
  await name(app, 1, 'Ravi');
  await place(app, 'Signature', [0.3, 0.5]);
  await expect(page.getByLabel('Must be filled in')).toHaveCount(0);
  await place(app, 'Text', [0.3, 0.6]);
  await place(app, 'Check box', [0.1, 0.6]);
  await expect(page.getByLabel('Must be filled in')).not.toBeChecked();
  await page.getByLabel('Must be filled in').check();
  await handOver(app, await save(app, 'Make the request'));
  const go = app.button('Save the signed file');
  await app.button('Sign here').click();
  await typeSignature(app);
  await page.getByRole('textbox', { name: 'Text' }).fill('   ');
  await page.getByRole('checkbox', { name: 'Check box' }).check();
  await expect(go).toBeDisabled();
  await expect(page.getByText('Some of your places are still empty')).toBeVisible();
  await page.getByRole('textbox', { name: 'Text' }).fill('Yes');
  await expect(go).toBeEnabled();
  await app.button('Clear my answers').click();
  await expect(app.button('Sign here')).toBeVisible();
  await expect(go).toBeDisabled();
});

test('the home page offers to sign, and other files get a clear answer', async ({ app }) => {
  const { page } = app;
  await app.open('sign-request', pdf('small'));
  await expect(page.getByText('This file has no signature request. Choose the file that the sender gave you.')).toBeVisible();
  await expect(app.button('Save the signed file')).toBeDisabled();
  await app.open('request-signatures');
  await name(app, 1, 'Ravi');
  await place(app, 'Signature', [0.3, 0.5]);
  const { name: file, bytes } = await save(app, 'Make the request');
  await app.startAgain();
  await page.goto('./#/');
  await page.locator('input[type=file]').setInputFiles([{ name: file, mimeType: 'application/pdf', buffer: Buffer.from(bytes) }]);
  await expect(page.getByText('This file asks for signatures.')).toBeVisible();
  await app.button('Sign this file').click();
  await expect(app.button('Sign here')).toBeVisible();
  await app.open('request-signatures');
  await expect(page.getByText('This file already has a request')).toBeVisible();
  await expect(app.button('Make the request')).toBeDisabled();
});

test('a request in a file with a password, and after another tool', async ({ app }) => {
  const { page } = app;
  await app.open('request-signatures', pdf('small'));
  await name(app, 1, 'Ravi');
  await place(app, 'Signature', [0.3, 0.7]);
  await save(app, 'Make the request');
  await app.passTo('page-numbers');
  await app.run('Add page numbers');
  await app.passTo('protect');
  await page.getByLabel('Password', { exact: true }).fill('open it');
  await page.getByLabel('Repeat the password').fill('open it');
  const locked = await save(app, 'Protect');
  await app.startAgain();
  await app.open('sign-request');
  await page.locator('input[type=file]').setInputFiles([{ name: locked.name, mimeType: 'application/pdf', buffer: Buffer.from(locked.bytes) }]);
  await page.getByLabel('Password').fill('open it');
  await app.button('Open file').click();
  await app.button('Sign here').click();
  await typeSignature(app);
  const { bytes } = await save(app, 'Save the signed file');
  const { text } = await expectSound(bytes);
  expect(text[0]).toContain('Ravi');
  expect(text).toHaveLength(5);
  expect(await dataIn(bytes)).toBeNull();
});

test('a request stops when somebody changed the pages or the data', async ({ app }, info) => {
  const { page } = app;
  await app.open('request-signatures', pdf('small'));
  await name(app, 1, 'Ravi');
  await place(app, 'Signature', [0.3, 0.7]);
  const request = await save(app, 'Make the request');
  const broken = 'The request in this file does not work any more';
  const open = async (bytes: Uint8Array): Promise<void> => {
    const path = info.outputPath('changed.pdf');
    writeFileSync(path, bytes);
    await app.open('sign-request', path);
  };
  await app.startAgain();
  const without = await qpdf({ 'in.pdf': request.bytes }, ['in.pdf', '--pages', '.', '2-5', '--', 'out.pdf']);
  await open(without.out!);
  await expect(page.getByText(broken)).toBeVisible();
  await expect(app.button('Sign here')).toHaveCount(0);
  const flat = await qpdf({ 'in.pdf': request.bytes }, ['in.pdf', '--generate-appearances', '--flatten-annotations=all', 'out.pdf']);
  await open(flat.out!);
  await expect(page.getByText(broken)).toBeVisible();
  for (const text of ['{"format":"ownpdf-request"', '{"format":"ownpdf-request","version":1,"title":"x","message":"","ordered":false,"people":[{"id":"p1","name":"<img src=x onerror=alert(1)>","signed":null}],"places":[]}', '\u0000\u0001']) {
    const other = await qpdf({ 'in.pdf': request.bytes, 'data.json': new TextEncoder().encode(text) }, ['in.pdf', '--add-attachment', 'data.json', '--key=ownpdf-request.json', '--filename=ownpdf-request.json', '--replace', '--', 'out.pdf']);
    await open(other.out!);
    await expect(page.getByText(broken)).toBeVisible();
  }
  // The same name on a normal file is not a request that works.
  const strange = await qpdf({ 'in.pdf': new Uint8Array(readFileSync(pdf('one'))), 'data.json': new TextEncoder().encode('hello') }, ['in.pdf', '--add-attachment', 'data.json', '--key=ownpdf-request.json', '--filename=ownpdf-request.json', '--', 'out.pdf']);
  await open(strange.out!);
  await expect(page.getByText(broken)).toBeVisible();
});

test('only with the keyboard', async ({ app }) => {
  const { page } = app;
  await app.open('request-signatures', pdf('one'));
  await name(app, 1, 'Ravi');
  await page.locator('.palette').getByRole('button', { name: 'Signature' }).press('Enter');
  await page.locator('.surface').press('Enter');
  // The new place has the focus, so the arrow keys move it.
  await expect(page.getByRole('button', { name: 'Signature: Ravi' })).toBeFocused();
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('Shift+ArrowDown');
  await app.button('Make the request').press('Enter');
  await expect(page.getByRole('heading', { name: 'Request ready' })).toBeVisible();
  const request = await app.file();
  const [spot] = (await dataIn(request.bytes))!.places;
  expect(spot!.y + spot!.height / 2).toBeCloseTo(842 / 2 + 50, 0);
  await handOver(app, request);
  await app.button('Next place').press('Enter');
  await expect(app.button('Sign here')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('radio', { name: 'Type' }).check();
  await app.button('Put on the page').press('Enter');
  await expect(app.button('Signature, filled in. Change it')).toBeVisible();
  await app.button('Save the signed file').press('Enter');
  await expect(page.getByText('Everybody has signed')).toBeVisible();
});
