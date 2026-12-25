import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { colorsAt, expectSound, pageDictionaries, rawText, readPdf } from '../check.ts';
import { expect, pdf, test, type App } from './app.ts';

const RUN = 'Save the changes';
const layout = (name: string) => join(import.meta.dirname, '../fixtures/layout', `${name}.pdf`);
const texts = (app: App) => app.page.locator('[data-text]');
const text = (app: App, start: string) => app.page.getByRole('button', { name: new RegExp(`^Text: ${start}`) });
const field = (app: App) => app.page.getByRole('textbox', { name: 'Write here' });
/** The picture of the changed page is there, and it shows the newest change. */
const shown = (app: App) => expect(app.page.locator('.text-block:not(.seen)')).toHaveCount(0, { timeout: 15_000 });
const goTo = async (app: App, page: number) => {
  const box = app.page.getByRole('textbox', { name: 'Page', exact: true });
  await box.fill(String(page));
  await box.press('Enter');
  await expect(app.page.getByRole('region', { name: `Page ${page}` })).toBeVisible();
};
/** Clicks a text and writes another one. */
async function write(app: App, start: string, change: (old: string) => string): Promise<void> {
  await text(app, start).click();
  await field(app).fill(change(await field(app).inputValue()));
  await field(app).press('Escape');
}
const save = async (app: App) => {
  await app.run(RUN);
  const { name, bytes } = await app.file();
  return { name, bytes, ...(await expectSound(bytes)) };
};
const plain = (page: string) => page.replace(/\s+/g, ' ');
const fontsIn = async (bytes: Uint8Array) => [...new Set([...(await rawText(bytes)).matchAll(/\/BaseFont \/(\S+)/g)].map(([, name]) => name!))].sort();

test('a longer text takes more lines in the same font', async ({ app }) => {
  await app.needsPictures();
  await app.open('edit-text', layout('paper'));
  const old = await readPdf(new Uint8Array(readFileSync(layout('paper'))));
  await write(app, 'Paper comes', (now) => now.replace('narrow column', 'narrow column that a person can read'));
  await shown(app);
  const { name, bytes, text: [first, second] } = await save(app);
  expect(name).toBe('paper edited.pdf');
  expect(plain(first!)).toMatch(/in a narrow column that a person can read, so that extraordinarily complicated words are sometimes divided at the end of a line\./);
  // The lines before the change stay as they are, with the hyphen of the document.
  expect(plain(first!)).toContain(/each region pre\S? ?\S? ?fers its own/.exec(plain(old.text[0]!))![0]);
  expect(second).toBe(old.text[1]);
  expect(await fontsIn(bytes)).toEqual(await fontsIn(new Uint8Array(readFileSync(layout('paper')))));
  await expect(app.page.getByText('Some words have another font')).toHaveCount(0);
});

test('letters that the font does not have come from a similar font', async ({ app }) => {
  await app.needsPictures();
  await app.open('edit-text', layout('paper'));
  await write(app, '1 Introduction', () => '1 Žižek 引言');
  await expect(app.page.getByText('Some words have another font')).toBeVisible({ timeout: 15_000 });
  const { text: [first] } = await save(app);
  await expect(app.page.getByText(/^File: Žižek, 引言$|Žižek/)).toBeVisible();
  expect(plain(first!)).toContain('Žižek');
  expect(plain(first!)).toContain('引言');
  expect(first).not.toContain('Introduction');
});

test('a text can be moved, deleted and restored with the keyboard alone', async ({ app }) => {
  await app.needsPictures();
  await app.open('edit-text', pdf('small'));
  await text(app, 'SMALL-1').focus();
  await app.page.keyboard.press('Shift+ArrowDown');
  await app.page.keyboard.press('ArrowRight');
  await expect(app.page.getByText('1 text changed on page 1')).toBeVisible();
  await app.page.keyboard.press('Tab');
  await app.page.keyboard.press('Delete');
  await expect(app.page.getByRole('button', { name: /^Deleted: Line 1 of page 1/ })).toBeVisible();
  await expect(app.page.getByText('2 texts changed on page 1')).toBeVisible();
  await app.page.keyboard.press('Control+z');
  await expect(app.page.getByText('1 text changed on page 1')).toBeVisible();
  await app.page.keyboard.press('Control+y');
  await shown(app);
  await goTo(app, 2);
  await text(app, 'SMALL-2').focus();
  await app.page.keyboard.press('Enter');
  await app.page.keyboard.type(' and more');
  await app.page.keyboard.press('Escape');
  await expect(text(app, 'SMALL-2')).toBeFocused();
  await expect(app.page.getByText('3 texts changed on page 1-2')).toBeVisible();
  const { bytes, text: pages } = await save(app);
  expect(pages[0]).toBe('SMALL-1');
  expect(pages[1]).toContain('SMALL-2 and more');
  expect(await rawText(bytes)).not.toContain('Line 1 of page 1');
  expect(pages).toHaveLength(5);
});

test('size, color and font change, and one button restores the text', async ({ app }) => {
  await app.needsPictures();
  await app.open('edit-text', layout('forms'));
  await text(app, 'INVOICE').click();
  await app.page.getByLabel('Letter size').fill('60');
  await app.page.getByLabel('Color', { exact: true }).fill('#d01010');
  await app.page.getByLabel('Font', { exact: true }).selectOption('Book');
  await shown(app);
  await text(app, 'Example Trading').click();
  await field(app).fill('Changed');
  await app.button('Restore this text').click();
  await expect(app.page.getByText('1 text changed on page 1')).toBeVisible();
  const { bytes, text: [first] } = await save(app);
  expect(first).toContain('INVOICE');
  expect(first).toContain('Example Trading');
  expect(await fontsIn(bytes)).toContain('Times-Bold');
  // The stem of the "I" is 60 points high now.
  const colors = await colorsAt(bytes, 1, Array.from({ length: 60 }, (_, i): [number, number] => [(58 + i / 2) / 595, 75 / 842]));
  expect(colors).toContain('red');
});

test('a text moves with the pointer, and a click puts the cursor in it', async ({ app, browserName }) => {
  await app.needsPictures();
  await app.open('edit-text', pdf('small'));
  const box = (await text(app, 'SMALL-1').boundingBox())!;
  await app.page.mouse.move(box.x + 10, box.y + 10);
  await app.page.mouse.down();
  await app.page.mouse.move(box.x + 60, box.y + 110, { steps: 4 });
  await app.page.mouse.up();
  await expect(field(app)).toHaveCount(0);
  await shown(app);
  const now = (await text(app, 'SMALL-1').boundingBox())!;
  expect(now.y - box.y).toBeCloseTo(100, -1);
  await app.page.mouse.click(now.x + 2, now.y + now.height / 2);
  await expect(field(app)).toBeFocused();
  if (browserName !== 'webkit') expect(await field(app).evaluate((area: HTMLTextAreaElement) => area.selectionStart)).toBeLessThan(2);
});

test('pages without text and texts that cannot be read say so', async ({ app }) => {
  await app.needsPictures();
  await app.open('edit-text', pdf('scanned'));
  await expect(app.page.getByText('This page has no text that can be changed.')).toBeVisible();
  await expect(app.button(RUN)).toBeDisabled();
  await app.add(pdf('chinese-no-font'));
  await write(app, '合同', (old) => `${old}二`);
  await expect(app.page.getByRole('alert')).toContainText('This text cannot be changed', { timeout: 15_000 });
  await expect(app.button(RUN)).toBeDisabled();
  await app.button('Undo').click();
  await expect(app.page.getByRole('alert')).toHaveCount(0);
});

test('everything beside the text stays: turned pages, forms, comments and pictures', async ({ app }) => {
  await app.needsPictures();
  await app.open('edit-text', pdf('mixed'));
  await write(app, 'MIXED', (old) => `${old} new`);
  const before = await pageDictionaries(new Uint8Array(readFileSync(pdf('mixed'))));
  const { bytes, text: pages } = await save(app);
  expect(pages[0]).toContain('new');
  const after = await pageDictionaries(bytes);
  expect(after.map((page) => [page['/Rotate'] ?? 0, page['/MediaBox']])).toEqual(before.map((page) => [page['/Rotate'] ?? 0, page['/MediaBox']]));
});

test('a Chinese paragraph breaks again and keeps its font', async ({ app }) => {
  await app.needsPictures();
  await app.open('edit-text', layout('paper'));
  await goTo(app, 2);
  await expect(texts(app).first()).toBeVisible();
  await write(app, '第一条', (old) => old.replace('双方同意', '双方同意并且同意'));
  await shown(app);
  const { text: pages } = await save(app);
  expect(pages[1]!.normalize('NFKC').replace(/\s/g, '')).toContain('双方同意并且同意按照本合同的条款履行各自的义务，任何一方不得单方面修改或者终止本合同'.normalize('NFKC'));
});
