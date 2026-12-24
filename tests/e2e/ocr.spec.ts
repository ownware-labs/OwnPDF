import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { colorsAt, expectSound, pageDictionaries } from '../check.ts';
import { expect, image, pdf, test, type App } from './app.ts';

const SCANS = 'tests/fixtures/scans/scans.pdf';
/** A Chinese text has no spaces, and a reader may add some between its parts. */
const flat = (text: string) => text.replaceAll(/\s+/g, ' ').trim();

async function languages(app: App, ...names: string[]): Promise<void> {
  for (const name of ['English', 'Malay', 'Chinese, simplified']) await app.page.getByRole('checkbox', { name }).setChecked(names.includes(name));
}

test('scans in three languages get text that can be searched', async ({ app }) => {
  test.setTimeout(90_000);
  await app.open('ocr', SCANS);
  await languages(app, 'English', 'Malay', 'Chinese, simplified');
  await app.page.getByRole('radio', { name: 'All pages' }).check();
  await app.run('Read the text');
  const { name, bytes } = await app.file();
  expect(name).toBe('scans searchable.pdf');
  const { text, sizes } = await expectSound(bytes);
  const [tilted, chinese, side, head, cut, empty, mixed] = text.map(flat);
  for (const page of [tilted, side, cut]) {
    for (const part of ['Rental agreement', 'This agreement starts on 1 January 2027', 'pays RM 1,450.00 before', 'Invoice number INV-20417']) expect(page).toContain(part);
  }
  for (const part of ['房屋租赁合同', '出租人负责维修屋顶']) expect(chinese!.replaceAll(' ', '')).toContain(part);
  for (const part of ['Perjanjian sewa rumah', 'Penyewa hendaklah membayar sewa', 'bertanggungjawab membaiki bumbung']) expect(head).toContain(part);
  expect(empty).toBe('');
  // The real text is there once, and the words of the picture are new.
  expect(mixed).toBe('This line is real text. PARKING ONLY Monday to Friday');
  // The page that lay on its side now stands upright, and the cut page keeps its size.
  expect(sizes.map(([width, height]) => width < height)).toEqual([true, true, true, true, true, true, true]);
  const pages = await pageDictionaries(bytes);
  expect(pages.map((page) => Number(page['/Rotate'] ?? 0))).toEqual([0, 0, 270, 180, 90, 0, 0]);
  expect(pages[4]!['/CropBox']).toEqual([20, 30, 822, 575]);
});

test('the page looks the same, and the text goes on to the next tool', async ({ app }) => {
  test.setTimeout(60_000);
  const before = new Uint8Array(readFileSync(SCANS));
  await app.open('ocr', SCANS);
  await app.page.getByRole('checkbox', { name: 'Turn pages upright' }).uncheck();
  await app.run('Read the text');
  // Two pages lie on their side or on their head, so their words are not certain.
  await expect(app.page.getByText('Some pages were hard to read')).toBeVisible();
  const { bytes } = await app.file();
  const places: [number, number][] = [[0.2, 0.15], [0.3, 0.16], [0.5, 0.2], [0.12, 0.09]];
  for (const page of [1, 5]) expect(await colorsAt(bytes, page, places)).toEqual(await colorsAt(before, page, places));

  await app.button('PDF to Word').click();
  await app.run('Make Word document');
  const document = new TextDecoder().decode(unzipSync((await app.file()).bytes)['word/document.xml']);
  expect(flat(document.replaceAll(/<[^>]+>/g, ''))).toContain('This agreement starts on 1 January 2027 and ends after twelve months. The tenant pays RM 1,450.00');
});

test('files that need no work, and pictures without words', async ({ app }) => {
  await app.open('ocr', pdf('small'));
  await languages(app);
  await expect(app.page.getByText('Choose at least one language')).toBeVisible();
  await languages(app, 'English');
  await app.button('Read the text').click();
  await expect(app.page.getByRole('alert')).toContainText('This file already has text');
  await app.button('Remove: small.pdf').click();
  await app.add(image('photo.jpg'));
  await app.button('Read the text').click();
  await expect(app.page.getByRole('alert')).toContainText('No text could be read');
});
