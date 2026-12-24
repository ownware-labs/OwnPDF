import { readFileSync } from 'node:fs';
import { expectSound } from '../check.ts';
import { USER_PASSWORD } from '../fixtures/make.ts';
import { qpdf } from '../qpdf.ts';
import { expect, pdf, test, type App } from './app.ts';

const list = (app: App) => app.page.locator('.change-list li');
const count = (app: App) => app.page.locator('.change-count');

test('two versions of a contract: every change is in the list, on the pages and in the report', async ({ app }) => {
  await app.open('compare', pdf('contract-old'), pdf('contract-new'));
  await expect(count(app)).toHaveText(/^\d+ differences$/);
  const texts = (await list(app).allInnerTexts()).map((text) => text.replaceAll('\n', ' | '));
  expect(texts).toContain('Changed, page 1 | 1,200 | 1,500');
  expect(texts).toContain('Changed, page 1 | thirty | fourteen');
  expect(texts).toContain('Changed, page 3 | sixty | ninety');
  expect(texts).toContain('Changed, page 3 | 三十 | 十四');
  expect(texts.filter((text) => text.startsWith('Added, page 2 | Annex A: price list'))).toHaveLength(1);
  expect(texts.filter((text) => text.startsWith('Removed, page 2 (Old) | 9. Both sides keep'))).toHaveLength(1);
  expect(texts.filter((text) => /Page \d|Meranti Trading, supply/.test(text)), 'page numbers and titles did not change').toEqual([]);

  await list(app).filter({ hasText: 'ninety' }).getByRole('button').click();
  await expect(app.page.locator('[data-chosen][data-side=new]')).toBeInViewport();
  await app.button('Next difference').click();
  await expect(app.page.locator('.change-list [aria-current]')).toHaveCount(1);
  await expect(app.page.locator('.change-list [aria-current]')).not.toContainText('ninety');

  await app.run('Write the report');
  const { name, bytes } = await app.file();
  expect(name).toBe('contract-old differences.pdf');
  const facts = await expectSound(bytes);
  // One page with the list, then one wide page for each pair of pages.
  expect(facts.sizes).toEqual([[595, 842], ...Array.from({ length: 3 }, () => [1239, 892])]);
  for (const words of ['Differences between two files', 'contract-old.pdf', 'Old: 1,200', 'New: 1,500', '三十']) expect(facts.text[0]).toContain(words);
  expect(facts.text[1], 'both versions stand on one page, and their text stays text').toMatch(/RM 1,200[^]*RM 1,500/);
  expect(facts.text[2]).toContain('no page here');
});

test('the look of the pages shows a change that has no words', async ({ app }) => {
  await app.open('compare', pdf('contract-old'), pdf('contract-new'));
  await app.page.getByLabel('How the pages look').check();
  await expect(list(app).first()).toContainText('Looks different, page 1');
  await expect(list(app).nth(1)).toContainText('Added, page 2');
  // The stamp at the upper right corner is a circle of 44 points.
  const places = await app.page.locator('.compare-row').first().locator('[data-side=new] rect').evaluateAll((marks) => marks.map((mark) => ['x', 'y', 'width', 'height'].map((key) => Number(mark.getAttribute(key)))));
  expect(places.some(([x, y, width, height]) => x! > 470 && x! < 482 && y! > 48 && y! < 60 && width! < 56 && height! < 56)).toBe(true);
  await app.button('On top of each other').click();
  await expect(app.page.locator('.compare-row').first().locator('canvas[data-ready]')).toHaveCount(2);
  await app.run('Write the report');
  expect((await expectSound((await app.file()).bytes)).sizes).toHaveLength(4);
});

test('equal files give no report, and the user is told', async ({ app }) => {
  await app.open('compare', pdf('small'), pdf('small'));
  await expect(app.page.getByText('Both files have the same words.')).toBeVisible();
  await expect(app.button('Write the report')).toBeDisabled();
  await app.page.getByLabel('How the pages look').check();
  await expect(app.page.getByText('The pages of both files look the same.')).toBeVisible();
});

test('the files can change places, and a third file takes the place of the first one', async ({ app }) => {
  await app.open('compare', pdf('contract-old'));
  await expect(app.page.getByText('Add one more file')).toBeVisible();
  await app.add(pdf('contract-new'));
  await expect(list(app).filter({ hasText: '1,500' }).locator('ins')).toHaveText('1,500');
  await app.button('Swap old and new').click();
  await expect(list(app).filter({ hasText: '1,500' }).locator('del')).toHaveText('1,500');
  await app.add(pdf('small'));
  await expect(app.page.locator('.compare-names span')).toHaveText(['contract-old.pdf', 'small.pdf']);
  await app.button('Take away the file "small.pdf"').click();
  await expect(app.page.getByText('Add one more file')).toBeVisible();
  await app.add(pdf('one'), pdf('small'), pdf('other'));
  await expect(app.page.getByText('This tool compares two files. The first two were kept.')).toBeVisible();
  await expect(app.page.locator('.compare-names span')).toHaveText(['one.pdf', 'small.pdf']);
});

test('pages without text are named', async ({ app }) => {
  await app.open('compare', pdf('scanned'), pdf('small'));
  await expect(app.page.getByText('Old: no text on pages 1-3.')).toBeVisible();
  await app.page.getByLabel('How the pages look').check();
  await expect(list(app).first()).toContainText('Looks different, page 1');
});

test('turned, large and cut pages stand upright in the report', async ({ app }) => {
  await app.open('compare', pdf('mixed'), pdf('boxes'));
  await expect(count(app)).toBeVisible();
  await app.run('Write the report');
  const { sizes } = await expectSound((await app.file()).bytes);
  // The second page of "mixed" is stored sideways: 1190.55 x 841.89. Beside it stands a page of 500 x 420.
  expect(sizes).toContainEqual([1739, 892]);
});

test('a long file with one page less is compared in seconds', async ({ app }) => {
  const { out } = await qpdf({ 'in.pdf': readFileSync(pdf('long')) }, ['in.pdf', '--pages', '.', '1-99,101-z', '--', 'out.pdf']);
  await app.open('compare', pdf('long'));
  await app.page.locator('input[type=file]').setInputFiles({ name: 'shorter.pdf', mimeType: 'application/pdf', buffer: Buffer.from(out!) });
  await expect(count(app)).toHaveText('1 difference', { timeout: 15_000 });
  await expect(list(app)).toContainText('Line 1 of page 100');
  await list(app).getByRole('button').click();
  await expect(app.page.locator('[data-chosen][data-side=old]')).toBeInViewport();
  await app.run('Write the report');
  expect((await expectSound((await app.file()).bytes)).sizes).toHaveLength(2);
});

test('a locked file is compared after its password', async ({ app }) => {
  await app.open('compare', pdf('small'), pdf('locked'));
  await app.page.getByLabel('Password').fill(USER_PASSWORD);
  await app.button('Open file').click();
  await expect(app.page.getByText('Both files have the same words.')).toBeVisible();
});
