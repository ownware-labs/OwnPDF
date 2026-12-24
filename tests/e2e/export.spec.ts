import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { expectSound } from '../check.ts';
import { USER_PASSWORD } from '../fixtures/make.ts';
import { expect, pdf, test, type App } from './app.ts';

const layout = (name: string) => join('tests/fixtures/layout', `${name}.pdf`);
const text = (bytes: Uint8Array) => strFromU8(bytes);
const flat = (value: string) => value.replace(/\s+/g, ' ');

/** Every part of an Office file must be XML that the browser accepts, and every part must be in the list of parts. */
async function expectOffice(app: App, bytes: Uint8Array): Promise<Record<string, string>> {
  const files = unzipSync(bytes);
  const parts = Object.fromEntries(Object.entries(files).filter(([name]) => /\.(xml|rels)$/.test(name)).map(([name, body]) => [name, text(body)]));
  const wrong = await app.page.evaluate((all) => Object.entries(all).filter(([, body]) => new DOMParser().parseFromString(body, 'text/xml').querySelector('parsererror')).map(([name]) => name), parts);
  expect(wrong).toEqual([]);
  expect(Object.keys(files)[0]).toBe('[Content_Types].xml');
  const listed = [...parts['[Content_Types].xml']!.matchAll(/PartName="\/([^"]+)"/g)].map(([, name]) => name);
  expect(listed.filter((name) => !files[name!])).toEqual([]);
  for (const [name, body] of Object.entries(parts).filter(([name]) => name.endsWith('.rels'))) {
    const folder = name.replace(/_rels\/[^/]+$/, '');
    const targets = [...body.matchAll(/Target="([^"]+)"(?! TargetMode)/g)].map(([, target]) => new URL(target!, `http://x/${folder}`).pathname.slice(1));
    expect(targets.filter((target) => !files[target]), name).toEqual([]);
  }
  return parts;
}

test('PDF to Word keeps headings, lists, tables, links and pictures', async ({ app }) => {
  await app.needsPictures();
  await app.open('pdf-to-word', layout('paper'), layout('forms'), layout('pictures'));
  await app.run('Make Word document');
  const { name, files } = await app.zip();
  expect(name).toBe('paper Word.zip');
  expect(Object.keys(files)).toEqual(['paper.docx', 'forms.docx', 'pictures.docx']);

  const paper = (await expectOffice(app, files['paper.docx']!))['word/document.xml']!;
  const order = ['A study of paper sizes', 'extraordinarily complicated', 'LAST-COLUMN-LINE', 'This full line', 'Prices without lines', '第一条'].map((part) => paper.indexOf(part));
  expect(order.every((at, i) => at > (order[i - 1] ?? 0)), String(order)).toBe(true);
  expect(paper).toMatch(/Heading1.*A study of paper sizes/);
  expect(paper).toMatch(/<w:numPr>.*First point/);
  expect(paper).toMatch(/<w:vertAlign w:val="superscript"\/><\/w:rPr><w:t[^>]*>1</);
  expect(paper).toContain('<w:hyperlink ');
  expect(paper).not.toContain('Office paper report');

  const forms = (await expectOffice(app, files['forms.docx']!))['word/document.xml']!;
  expect(forms).toContain('<w:gridSpan w:val="3"/>');
  expect(forms).toContain('w:orient="landscape"');

  const parts = await expectOffice(app, files['pictures.docx']!);
  // The photo comes three times. One is turned, so it needs a second file.
  expect(Object.keys(unzipSync(files['pictures.docx']!)).filter((part) => part.includes('media'))).toEqual(['word/media/image1.jpg', 'word/media/image2.png', 'word/media/image3.png']);
  expect(parts['word/document.xml']!.split('<w:drawing>')).toHaveLength(5);
  expect(parts['word/document.xml']).toMatch(/TEXT-BEFORE.*<w:drawing>.*TEXT-BETWEEN.*<w:drawing>.*TEXT-AFTER.*WHITE-TEXT.*SIDE-TEXT along the edge/);
});

test('PDF to Excel finds tables and numbers', async ({ app }) => {
  await app.open('pdf-to-excel', layout('forms'));
  await app.run('Make Excel file');
  const { name, bytes } = await app.file();
  expect(name).toBe('forms.xlsx');
  const parts = await expectOffice(app, bytes);
  expect([...parts['xl/workbook.xml']!.matchAll(/sheet name="([^"]+)"/g)].map(([, sheet]) => sheet)).toEqual(['Table 1', 'Table 2', 'Table 3', 'Table 4']);
  const items = parts['xl/worksheets/sheet2.xml']!;
  for (const value of ['<v>1250</v>', '<v>-50</v>', '文件夹（蓝色）', '<mergeCell ref="A5:C5"/>']) expect(items).toContain(value);
  expect(parts['xl/worksheets/sheet3.xml']).toMatch(/<v>0.045<\/v>.*<v>-1.1<\/v>/);

  await app.startAgain();
  await app.open('pdf-to-excel', layout('forms'));
  await app.page.getByLabel(/^The whole text of each page/).check();
  await app.run('Make Excel file');
  const pages = await expectOffice(app, (await app.file()).bytes);
  expect([...pages['xl/workbook.xml']!.matchAll(/sheet name="([^"]+)"/g)].map(([, sheet]) => sheet)).toEqual(['Page 1', 'Page 2']);
  expect(pages['xl/worksheets/sheet1.xml']).toContain('A frame with one text');
});

test('PDF to PowerPoint makes a slide with text that can change', async ({ app }) => {
  await app.needsPictures();
  await app.open('pdf-to-powerpoint', layout('forms'), pdf('scanned'));
  await app.run('Make slides');
  await expect(app.page.getByText('Some slides are only pictures')).toBeVisible();
  const { files } = await app.zip();
  const parts = await expectOffice(app, files['forms.pptx']!);
  expect(Object.keys(parts).filter((name) => /slide\d+\.xml$/.test(name))).toHaveLength(2);
  expect(parts['ppt/slides/slide1.xml']).toMatch(/<p:pic>.*<a:t>INVOICE<\/a:t>/);
  expect(Object.keys(unzipSync(files['scanned.pptx']!)).filter((name) => name.includes('media'))).toHaveLength(3);
  await expectOffice(app, files['scanned.pptx']!);
});

test('PDF to text and Markdown follow the order of reading', async ({ app }) => {
  await app.open('pdf-to-text', layout('paper'), pdf('chinese'), pdf('scanned'));
  await app.run('Make text file');
  await expect(app.page.getByText('This file has no text.')).toBeVisible();
  await expect(app.page.getByText('File: scanned.pdf')).toBeVisible();
  const { files } = await app.zip();
  expect(Object.keys(files)).toEqual(['paper.txt', 'chinese.txt']);
  const paper = text(files['paper.txt']!);
  expect(paper).toContain('words are sometimes divided at the end of a line.\n\nA second paragraph');
  expect(paper).toContain('Paper\tWhite, 80 g\t1,200\tRM 45.50\n');
  expect(paper).not.toContain('Page 1 of 2');
  expect(text(files['chinese.txt']!)).toContain('合同第一页');

  await app.startAgain();
  await app.open('pdf-to-text', layout('forms'));
  await app.page.getByLabel(/^As it stands on the page/).check();
  await app.run('Make text file');
  const places = text((await app.file()).bytes);
  expect(places).toMatch(/Example Trading {20,}Invoice no\. 0042\n/);
  expect(places).toContain('Page 1 of 2');

  await app.startAgain();
  await app.open('pdf-to-markdown', layout('paper'));
  await app.run('Make Markdown file');
  const markdown = text((await app.file()).bytes);
  for (const part of ['# A study of paper sizes in small offices\n', '\n## 2 Method\n', '| Paper | White, 80 g | 1,200 | RM 45.50 |', 'This word is **bold** and this is a [link to a page](<https://example.com/page>).']) expect(markdown).toContain(part);
});

test('a long file, a locked file and a file without text', async ({ app }) => {
  await app.open('pdf-to-text', pdf('long'));
  await app.run('Make text file');
  expect(flat(text((await app.file()).bytes))).toContain('of page 240');
  await app.startAgain();

  await app.open('pdf-to-text', pdf('locked'));
  await app.page.getByLabel('Password').fill(USER_PASSWORD);
  await app.button('Open file').click();
  await app.run('Make text file');
  expect(text((await app.file()).bytes)).toContain('of page 5');
  await app.startAgain();

  await app.open('pdf-to-word', pdf('scanned'));
  await app.button('Make Word document').click();
  await expect(app.page.getByRole('alert')).toContainText('This file has no text');

  // The files stay open for the next tool. With more than one, the message names the file.
  await app.open('pdf-to-excel', pdf('small'));
  await app.button('Make Excel file').click();
  await expect(app.page.getByRole('alert')).toContainText('(scanned.pdf)');
  await app.button('Remove: scanned.pdf').click();
  await app.button('Make Excel file').click();
  await expect(app.page.getByRole('alert')).toContainText('No tables found');
});

test('LibreOffice opens the new files and finds the same words', async ({ app, context, browserName }) => {
  test.skip(!existsSync('dist/office/pack.json'), 'This build has no Office pack. Run "npm run office" first.');
  await app.needsPictures();
  test.setTimeout(90_000);
  const made: { name: string; mimeType: string; buffer: Buffer }[] = [];
  for (const [tool, action] of [['pdf-to-word', 'Make Word document'], ['pdf-to-excel', 'Make Excel file'], ['pdf-to-powerpoint', 'Make slides']] as const) {
    await app.open(tool, layout('forms'));
    await app.run(action);
    const { name, bytes } = await app.file();
    made.push({ name, mimeType: '', buffer: Buffer.from(bytes) });
    await app.startAgain();
  }
  await context.setOffline(false);
  await app.open('any-to-pdf');
  await expect(app.button('Choose files')).toBeVisible({ timeout: 40_000 });
  if (browserName !== 'webkit') await context.setOffline(true);
  await app.page.locator('input[type=file]').setInputFiles(made);
  await app.run(/^Make/);
  const { files } = await app.zip();
  expect(Object.keys(files)).toHaveLength(3);
  for (const [name, bytes] of Object.entries(files)) {
    const words = flat((await expectSound(bytes)).text.join(' '));
    for (const part of ['Printing paper, size A4', '1,250.00', '文件夹（蓝色）', 'Singapore']) expect(words, name).toContain(part);
  }
});
