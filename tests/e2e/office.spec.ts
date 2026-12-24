import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Page } from '@playwright/test';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { expectSound, readPdf } from '../check.ts';
import { plainHost } from '../plainHost.ts';
import { expect, image, pdf, test, type App } from './app.ts';

const office = (name: string) => join('tests/fixtures/office', name);
const bytes = (path: string) => new Uint8Array(readFileSync(path));
const upload = (name: string, buffer: Uint8Array) => ({ name, mimeType: '', buffer: Buffer.from(buffer) });
const CHINESE = '合同第一条';

test.skip(!existsSync('dist/office/pack.json'), 'This build has no Office pack. Run "npm run office" first.');
// Each test loads 66 MB once and starts LibreOffice.
test.beforeEach(() => test.setTimeout(90_000));

/** Loads the Office pack with the network on. The work itself happens without a network. */
async function start(app: App, tool: string): Promise<void> {
  const context = app.page.context();
  await context.setOffline(false);
  await app.open(tool);
  await expect(app.button('Choose files')).toBeVisible({ timeout: 40_000 });
  if (context.browser()?.browserType().name() !== 'webkit') await context.setOffline(true);
}

/** Puts files into the hidden file field, also those that exist only in memory. */
async function give(page: Page, ...files: (string | ReturnType<typeof upload>)[]): Promise<void> {
  const parts = files.map((file) => (typeof file === 'string' ? upload(basename(file), bytes(file)) : file));
  await page.locator('input[type=file]').setInputFiles(parts);
  await expect(page.getByText('Opening', { exact: true })).toHaveCount(0);
}

const words = async (file: Uint8Array): Promise<string> => (await expectSound(file)).text.join(' ').replace(/\s+/g, ' ');

test('Word, OpenDocument, RTF and text files become PDF', async ({ app }) => {
  await start(app, 'word-to-pdf');
  await give(app.page, office('report.docx'), office('report.doc'), office('report.odt'), office('letter.rtf'), office('notes.txt'));
  await expect(app.page.getByRole('status').filter({ hasText: '5 files' })).toHaveText('5 files');
  await app.run('Make PDF');
  const { files } = await app.zip();
  expect(Object.keys(files)).toEqual(['report.pdf', 'report (2).pdf', 'report (3).pdf', 'letter.pdf', 'notes.pdf']);
  for (const name of ['report.pdf', 'report (2).pdf', 'report (3).pdf']) {
    const facts = await expectSound(files[name]!);
    const text = facts.text.join(' ');
    expect(facts.sizes[0]).toEqual([595, 842]);
    for (const part of ['Quarterly report', CHINESE, 'HEADER-TEXT', 'Second point', 'LAST-LINE']) expect(text, name).toContain(part);
    expect(facts.outline.map(([title]) => title)).toContain('Quarterly report');
  }
  expect(await words(files['letter.pdf']!)).toContain('RTF-TITLE');
  expect((await readPdf(files['notes.pdf']!)).sizes[0]).toEqual([595, 842]);
  expect(await words(files['notes.pdf']!)).toContain(CHINESE);
});

test('Excel, OpenDocument and CSV files become PDF, also with one page for each sheet', async ({ app }) => {
  await start(app, 'excel-to-pdf');
  await give(app.page, office('table.xlsx'), office('table.xls'), office('table.ods'), upload('prices.csv', strToU8('名称;价格\n纸;12,50\n"a;b";3')));
  await app.run('Make PDF');
  const first = await app.zip();
  for (const name of ['table.pdf', 'table (2).pdf', 'table (3).pdf']) {
    const facts = await expectSound(first.files[name]!);
    expect(facts.text.length, name).toBe(2);
    // The total is a formula, so the engine must work it out.
    expect(facts.text.join(' '), name).toMatch(/TOTAL\s+RM 4,860\.00/);
  }
  expect(await words(first.files['prices.pdf']!)).toMatch(/名称 .*价格.*12,50.*a;b/);

  await app.button('Back to the pages').click();
  await app.page.getByText('One page for each sheet').click();
  await app.run('Make PDF');
  const second = await app.zip();
  expect((await expectSound(second.files['table.pdf']!)).text).toHaveLength(1);
});

test('PowerPoint and OpenDocument slides become PDF, with notes and hidden slides on request', async ({ app }) => {
  await start(app, 'powerpoint-to-pdf');
  await give(app.page, office('slides.pptx'), office('slides.ppt'), office('slides.odp'));
  await app.run('Make PDF');
  for (const file of Object.values((await app.zip()).files)) {
    const facts = await expectSound(file);
    expect(facts.text.map((text) => /SLIDE-\d/.exec(text)?.[0])).toEqual(['SLIDE-1', 'SLIDE-2']);
    expect(facts.sizes[0]).toEqual([720, 405]);
    expect(facts.text.join(' ')).not.toContain('NOTE-');
  }
  await app.button('Back to the pages').click();
  await app.page.getByText('Add the speaker notes').click();
  await app.page.getByText('Include hidden slides').click();
  await app.run('Make PDF');
  const { files } = await app.zip();
  const text = await words(files['slides.pdf']!);
  for (const part of ['SLIDE-3', 'NOTE-1', 'NOTE-2']) expect(text).toContain(part);
});

test('a web page and an EPUB book become PDF and load nothing from the web', async ({ app }) => {
  // The test fails when the page, or any worker, asks another host. The sample names a style sheet and a picture on one.
  await start(app, 'web-to-pdf');
  const page = strToU8('<meta charset="gb2312"><h1>GB</h1><p>');
  await give(app.page, office('page.html'), office('book.epub'), upload('old.htm', Uint8Array.from([...page, 0xd6, 0xd0, 0xce, 0xc4])));
  await app.run('Make PDF');
  const { files } = await app.zip();
  expect(await words(files['page.pdf']!)).toMatch(/HTML-TITLE.*合同第一条/);
  expect(await words(files['book.pdf']!)).toContain('EPUB-TITLE');
  expect(await words(files['old.pdf']!)).toContain('中文');
});

test('a macro in a document does not run', async ({ app }) => {
  await start(app, 'word-to-pdf');
  await give(app.page, office('macro.fodt'));
  await app.run('Make PDF');
  const text = await words((await app.file()).bytes);
  expect(text).toContain('MACRO-DID-NOT-RUN');
  expect(text).not.toContain('MACRO-RAN');
});

test('a ZIP file with mixed files becomes one PDF in the chosen order', async ({ app }) => {
  await start(app, 'any-to-pdf');
  const folder = zipSync({
    'job/1 report.docx': bytes(office('report.docx')), 'job/2 plan.pdf': bytes(pdf('small')), 'job/10 table.xlsx': bytes(office('table.xlsx')), 'job/3 photo.jpg': bytes(image('photo.jpg')),
    '__MACOSX/job/._1 report.docx': strToU8('x'), 'job/.DS_Store': strToU8('x'), 'job/program.exe': Uint8Array.of(77, 90, 0, 1, 2),
  });
  await give(app.page, upload('job.zip', folder));
  await expect(app.page.getByText('Some files in the ZIP file were left out')).toBeVisible();
  await expect(app.page.locator('.file .name')).toHaveText(['11 report.docx', '22 plan.pdf', '33 photo.jpg', '410 table.xlsx']);
  await app.button('Move earlier: 2 plan.pdf').click();
  await app.page.getByText('One PDF with all files').click();
  await app.run('Make PDF');
  const { text } = await expectSound((await app.file()).bytes);
  const at = (part: string) => text.findIndex((page) => page.includes(part));
  expect(at('SMALL-1')).toBe(0);
  expect(at('Quarterly report')).toBeGreaterThan(at('SMALL-1'));
  expect(at('TOTAL')).toBeGreaterThan(at('LAST-LINE') + 1);
});

test('files that cannot be used say why, and do not stop the others', async ({ app }) => {
  await start(app, 'word-to-pdf');
  const parts = unzipSync(bytes(office('report.docx')));
  const broken = zipSync({ ...parts, 'word/document.xml': strToU8('<w:document><not closed') });
  const noBook = Object.fromEntries(Object.entries(unzipSync(bytes(office('table.xlsx')))).filter(([name]) => name !== 'xl/workbook.xml'));
  await give(app.page, upload('cut.docx', bytes(office('report.docx')).slice(0, 9000)), upload('pages.pages', zipSync({ 'Index/Document.iwa': strToU8('x') })), upload('notes.exe', Uint8Array.of(1, 2, 0, 3)));
  await expect(app.page.getByText('This file is damaged')).toBeVisible();
  await expect(app.page.getByText('This Apple file holds no PDF')).toBeVisible();
  await expect(app.page.getByText('OwnPDF cannot read this type of file')).toBeVisible();
  for (const name of ['cut.docx', 'pages.pages', 'notes.exe']) await app.page.locator('.file', { hasText: name }).getByRole('button', { name: 'Remove' }).click();

  await give(app.page, upload('broken.docx', broken));
  await app.run('Make PDF');
  await expect(app.page.locator('.note')).toContainText('The new PDF is empty');
  await app.startAgain();

  await start(app, 'excel-to-pdf');
  await give(app.page, upload('no book.xlsx', zipSync(noBook)));
  await app.button('Make PDF').click();
  await expect(app.page.getByRole('alert')).toContainText('A document could not be turned into a PDF');
  await give(app.page, office('data.csv'));
  await app.run('Make PDF');
  await expect(app.page.locator('.note')).toContainText('no book.xlsx');
  expect(await words((await app.file()).bytes)).toContain('Ink, blue');
});

test('an Apple file gives the PDF inside it, and a locked file says what to do', async ({ app }) => {
  await start(app, 'any-to-pdf');
  // The upper folder of the old Office format, with the two names that a locked file has.
  const locked = new Uint8Array(1536);
  const view = new DataView(locked.buffer);
  locked.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  for (const [at, value] of [[24, 0x3e], [26, 3], [28, 0xfffe], [30, 9], [32, 6]] as const) view.setUint16(at, value, true);
  for (const [at, value] of [[44, 1], [48, 1], [56, 4096], [60, -2], [68, -2], [76, 0]] as const) view.setInt32(at, value, true);
  locked.fill(255, 80, 1024);
  view.setInt32(512, -3, true);
  view.setInt32(516, -2, true);
  for (const [i, name] of ['Root Entry', 'EncryptionInfo', 'EncryptedPackage'].entries()) {
    const entry = 1024 + i * 128;
    [...name].forEach((letter, at) => view.setUint16(entry + at * 2, letter.charCodeAt(0), true));
    view.setUint16(entry + 64, name.length * 2 + 2, true);
    locked[entry + 66] = i ? 2 : 5;
  }
  await give(app.page, upload('letter.pages', zipSync({ 'QuickLook/Preview.pdf': bytes(pdf('small')), 'Index/Document.iwa': strToU8('x') })), upload('secret.docx', locked));
  await expect(app.page.locator('.file', { hasText: 'secret.docx' })).toContainText(/password/i);
  await app.page.locator('.file', { hasText: 'secret.docx' }).getByRole('button', { name: 'Remove' }).click();
  await app.run(/^Make/);
  const { name, bytes: made } = await app.file();
  expect(name).toBe('letter.pdf');
  expect((await expectSound(made)).text[0]).toContain('SMALL-1');
});

test('on a simple host the pack loads on request, survives a restart, and works without a network', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium treats a name under localhost as this computer');
  const host = await plainHost();
  const context = await browser.newContext({ locale: 'en-US' });
  try {
    const page = await context.newPage();
    // The name is not "localhost", so the app asks before it loads.
    await page.goto(`http://pdf.localhost:${host.port}/#/word-to-pdf`);
    await expect(page.getByText('These tools use LibreOffice')).toBeVisible();
    await page.getByRole('button', { name: /^Load \d+ MB$/ }).click();
    await page.getByRole('button', { name: 'Reload the page' }).click({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Choose files' })).toBeVisible({ timeout: 30_000 });
    await context.setOffline(true);
    await page.reload();
    await give(page, office('letter.rtf'));
    await page.getByRole('button', { name: 'Make PDF' }).click();
    await expect(page.getByRole('heading', { name: 'Your file is ready' })).toBeVisible({ timeout: 40_000 });
  } finally {
    await context.close();
    host.close();
  }
});

test('a copy without the pack says so', async ({ browser }) => {
  const host = await plainHost(/^\/office\//);
  const context = await browser.newContext({ locale: 'en-US' });
  try {
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${host.port}/#/word-to-pdf`);
    await expect(page.getByText('This copy of OwnPDF has no Office tools')).toBeVisible();
  } finally {
    await context.close();
    host.close();
  }
});
