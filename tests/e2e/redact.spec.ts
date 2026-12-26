import { PDFDocument } from '@cantoo/pdf-lib';
import { colorsAt, expectSound, rawText } from '../check.ts';
import { SECRETS } from '../fixtures/secrets.ts';
import { expect, pdf, test, viewOf, type App } from './app.ts';

const RUN = 'Remove what is marked';
const WIDTH = 595;
interface Place { x: number; y: number; width: number; height: number }

/** Drags over the page, in points from its upper left corner. */
async function drag(app: App, { x, y, width, height }: Place): Promise<void> {
  await app.page.evaluate(() => scrollTo(0, 0));
  const box = (await app.page.locator('.page-sheet').boundingBox())!;
  const scale = box.width / WIDTH;
  const view = await viewOf(app.page);
  // The page is higher than the window. The place must be in view.
  await app.page.locator('.stage').evaluate((stage, top) => { stage.scrollTop += top; }, box.y + y * scale - view.height / 2);
  const now = (await app.page.locator('.page-sheet').boundingBox())!;
  await app.page.mouse.move(now.x + x * scale, now.y + y * scale);
  await app.page.mouse.down();
  await app.page.mouse.move(now.x + (x + width / 2) * scale, now.y + (y + height / 2) * scale);
  await app.page.mouse.move(now.x + (x + width) * scale, now.y + (y + height) * scale);
  await app.page.mouse.up();
}
const goTo = async (app: App, page: number) => {
  const field = app.page.getByRole('textbox', { name: 'Page', exact: true });
  await field.fill(String(page));
  await field.press('Enter');
  await expect(app.page.getByRole('region', { name: `Page ${page}` })).toBeVisible();
};

/** Every way in which a word can stand in a file. */
const forms = (word: string): string[] => {
  const bytes = Buffer.from(word, 'latin1');
  const wide = Buffer.from([...bytes].flatMap((byte) => [0, byte]));
  return [word, bytes.toString('hex'), wide.toString('latin1'), wide.toString('hex')];
};
async function expectGone(bytes: Uint8Array, ...words: string[]): Promise<void> {
  const raw = (await rawText(bytes)).toLowerCase();
  for (const word of words) for (const form of forms(word)) expect(raw.includes(form.toLowerCase()), `"${word}" is in the file`).toBe(false);
}

/** Nobody can cut these: the tile of a pattern, a picture inside the page commands, and slanted lines. */
const UNCUTTABLE = ['pattern', 'small picture', 'outlines'];

async function redactSecrets(app: App, secrets: typeof SECRETS): Promise<Uint8Array> {
  await app.open('redact', pdf('secrets'));
  await app.button('Mark area').click();
  for (const page of [1, 2, 3, 4, 5]) {
    if (page > 1) await goTo(app, page);
    for (const secret of secrets.filter((entry) => entry.page === page)) await drag(app, secret);
  }
  await expect(app.page.getByText(`${secrets.length} areas on page 1-5`)).toBeVisible();
  await app.run(RUN);
  const { name, bytes } = await app.file();
  expect(name).toBe('secrets redacted.pdf');
  const { text, title, outline } = await expectSound(bytes);
  expect([title, outline]).toEqual(['', []]);
  // The same group stands on this page two times, and only one of them is marked.
  expect(text[1]).toContain('left SECRETGG right');
  expect(text.join(' ').replace('SECRETGG', '')).not.toMatch(/SECRET|机密/);
  expect(text[0]!.match(/left/g)).toHaveLength(6);
  expect(text[0]!.match(/right/g)).toHaveLength(6);
  expect(text[0]).toContain('左边');
  expect(text[1]).toMatch(/left.*right.*cyan stays cyan/);
  expect(text[3]).toMatch(/left.*right/);
  expect(text[4]).toMatch(/left.*right/);
  for (const page of [1, 2, 3, 4]) {
    const spots = secrets.filter((secret) => secret.page === page).map(({ x, y, width, height }): [number, number] => [(x + width / 2) / WIDTH, (y + height / 2) / 842]);
    expect(await colorsAt(bytes, page, spots)).toEqual(spots.map(() => 'dark'));
  }
  return bytes;
}

test('private content is gone from every kind of place', async ({ app }) => {
  await app.needsPictures();
  const bytes = await redactSecrets(app, SECRETS.filter(({ name }) => !UNCUTTABLE.includes(name)));
  await expect(app.page.getByText('Some pages became pictures')).toHaveCount(0);
  // These places were not marked, so their words stay.
  const raw = await rawText(bytes);
  expect([...new Set(raw.match(/SECRET[A-Z]{2}/g))].sort()).toEqual(['SECRETGG', 'SECRETHH']);
  await expectGone(bytes, ...[...'ABCDEFIJKLMNOPQR'].map((letter) => `SECRET${letter}${letter}`), 'hidden words');
  const file = await PDFDocument.load(bytes);
  expect(file.getPages()[0]!.node.Annots()!.size()).toBe(1);
});

test('a page that cannot be cut becomes a picture, and its other text stays', async ({ app }) => {
  await app.needsPictures();
  const bytes = await redactSecrets(app, SECRETS);
  await expect(app.page.getByText('Some pages became pictures')).toBeVisible();
  await expectGone(bytes, ...[...'ABCDEFHIJKLMNOPQR'].map((letter) => `SECRET${letter}${letter}`), 'hidden words');
});

test('a search marks a text on all pages', async ({ app }) => {
  await app.needsPictures();
  await app.open('redact', pdf('small'));
  const field = app.page.getByLabel('Find text');
  await field.fill('nothing like this');
  await field.press('Enter');
  await expect(app.page.getByText('Nothing was found.')).toBeVisible();
  await field.fill('small-3');
  await app.button('Mark all').click();
  await expect(app.page.getByText('1 place marked on 1 page.')).toBeVisible();
  await field.fill('SMALL');
  await app.button('Mark all').click();
  await expect(app.page.getByText('4 places marked on 4 pages.')).toBeVisible();
  await expect(app.page.getByText('1 place was marked before.')).toBeVisible();
  await app.button('Undo').click();
  await expect(app.page.getByText('1 area on page 3')).toBeVisible();
  await app.button('Redo').click();
  await app.run(RUN);
  const { bytes } = await app.file();
  const { text } = await expectSound(bytes);
  expect(text).toHaveLength(5);
  expect(text[2]).toMatch(/^Line 1 of page 3/);
  expect(text[0]).toMatch(/^-1 +Line 1/);
  await expectGone(bytes, 'SMALL');
});

test('words snap to the pointer, and a mark can go away again', async ({ app }) => {
  await app.needsPictures();
  await app.open('redact', pdf('secrets'));
  const marks = app.page.getByRole('button', { name: 'Marked area' });
  await drag(app, { x: 100, y: 95, width: 0, height: 0 });
  await expect(marks).toHaveCount(1);
  // The second click selects the mark.
  await drag(app, { x: 100, y: 95, width: 0, height: 0 });
  await expect(marks).toHaveAttribute('aria-pressed', 'true');
  await app.page.keyboard.press('Delete');
  await expect(marks).toHaveCount(0);
  // From the middle of a word on the first line to the middle of a word on the second.
  await drag(app, { x: 100, y: 95, width: 5, height: 40 });
  await expect(marks).toHaveCount(2);
  await app.run(RUN);
  const { bytes } = await app.file();
  const { text } = await expectSound(bytes);
  await expectGone(bytes, 'SECRETAA', 'SECRETBB');
  expect(text[0]).toMatch(/^left +right +left? *SECRETCC/);
});

test('answers and comments go away with the page below them', async ({ app }) => {
  await app.needsPictures();
  await app.open('fill-forms', pdf('form'));
  await app.page.locator('.answer[type=text]').first().fill('Private Person');
  await app.run(/^Save/);
  await app.passTo('redact');
  await app.page.getByLabel('Find text').fill('private person');
  await app.button('Mark all').click();
  await expect(app.page.getByText('1 place marked on 1 page.')).toBeVisible();
  await app.run(RUN);
  const { bytes } = await app.file();
  await expectSound(bytes);
  await expectGone(bytes, 'Private', 'Person');
});

test('a scan loses its pixels, and the search says that it cannot read it', async ({ app }) => {
  await app.needsPictures();
  await app.open('redact', pdf('scanned'));
  await app.button('E-mail addresses').click();
  await expect(app.page.getByText('3 pages have no text to search')).toBeVisible();
  await app.button('Mark area').click();
  await app.page.getByLabel('White').check();
  const { width, height } = (await app.page.locator('.page-sheet').boundingBox())!;
  await drag(app, { x: 0.05 * WIDTH, y: 0.05 * WIDTH * (height / width), width: 0.3 * WIDTH, height: 0.3 * WIDTH });
  await app.run(RUN);
  const { bytes } = await app.file();
  expect((await expectSound(bytes)).text).toHaveLength(3);
  expect((await colorsAt(bytes, 1, [[0.2, 0.15], [0.9, 0.1]]))[0]).toBe('white');
});

test('no program can read the removed words from the look of the page', async ({ app }) => {
  await app.needsPictures();
  await app.open('redact', pdf('secrets'));
  await app.page.getByLabel('White').check();
  for (const word of ['SECRETAA', 'SECRETBB', 'SECRETCC', 'SECRETDD', 'SECRETEE', 'SECRETFF']) {
    await app.page.getByLabel('Find text').fill(word);
    await app.button('Mark all').click();
    await expect(app.page.getByText(/^1 place marked on 1 page/)).toBeVisible();
  }
  await app.run(RUN);
  await app.passTo('ocr');
  await app.page.getByLabel(/^All pages/).check();
  await app.button('Read the text').click();
  await expect(app.page.getByRole('heading', { name: /(is|are) ready$/ })).toBeVisible({ timeout: 40_000 });
  const { text } = await expectSound((await app.file()).bytes);
  expect(text[0]).toMatch(/left.*right/);
  expect(text[0]).not.toMatch(/SECRET(AA|BB|CC|DD|EE|FF)|S.?ECR/);
});
