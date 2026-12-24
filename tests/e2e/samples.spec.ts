import { expectSound, tags } from '../check.ts';
import { USER_PASSWORD } from '../fixtures/make.ts';
import { App, expect, pdf, test } from './app.ts';

/** Every tool with every kind of sample. The network is off and every new PDF must pass "qpdf --check". */

const SAMPLES: [string, number][] = [['small', 5], ['long', 240], ['scanned', 3], ['chinese', 2], ['mixed', 4], ['form', 2], ['wrong-table', 5], ['locked', 5], ['questions', 2], ['boxes', 5], ['shared', 3]];

/** Opens one sample in an empty tool. */
async function open(app: App, tool: string, sample: string): Promise<void> {
  await app.open(tool, pdf(sample));
  if (sample === 'locked') {
    await app.page.getByLabel('Password').fill(USER_PASSWORD);
    await app.button('Open file').click();
  }
  await expect(app.page.getByText(/^1 file, \d+ pages?$/)).toBeVisible();
}

const JOBS: Record<string, (app: App, pages: number) => Promise<number[]>> = {
  async merge(app, pages) {
    await app.add(pdf('one'));
    await app.run('Merge 2 files');
    return [pages + 1];
  },
  async split(app, pages) {
    await app.button('Cut after page 1').click();
    await app.run('Split into 2 files');
    return [1, pages - 1];
  },
  async extract(app) {
    await app.page.getByLabel('Pages', { exact: true }).fill('2, 1');
    await app.run('Extract 2 pages');
    return [2];
  },
  async delete(app, pages) {
    await app.button('Page 1').click();
    await app.run('Delete 1 page');
    return [pages - 1];
  },
  async organize(app, pages) {
    await app.button('Page 2').click();
    await app.button('Move earlier').click();
    await app.run('Save new order');
    return [pages];
  },
  async rotate(app, pages) {
    await app.button('Rotate all left').click();
    await app.run('Save rotation');
    return [pages];
  },
  async flatten(app, pages) {
    await app.run('Flatten');
    return [pages];
  },
  async compress(app, pages) {
    await app.run('Compress');
    return [pages];
  },
  async 'page-numbers'(app, pages) {
    await app.run('Add page numbers');
    return [pages];
  },
  async watermark(app, pages) {
    await app.page.getByRole('textbox', { name: 'Text' }).fill('Draft 草稿');
    await app.page.getByLabel('Repeat nine times on each page').check();
    await app.run('Add watermark');
    return [pages];
  },
  async crop(app, pages) {
    await app.page.getByLabel('Left', { exact: true }).fill('10');
    await app.run('Crop');
    return [pages];
  },
  async edit(app, pages) {
    await app.button('Rectangle').click();
    await app.page.locator('.surface').click({ position: { x: 100, y: 100 } });
    await app.run('Save the changes');
    return [pages];
  },
};

for (const [tool, job] of Object.entries(JOBS)) {
  test(`${tool} works with every sample`, async ({ app }) => {
    for (const [sample, pages] of SAMPLES) {
      await test.step(sample, async () => {
        await open(app, tool, sample);
        const expected = await job(app, pages);
        const files = expected.length === 1 ? [(await app.file()).bytes] : Object.values((await app.zip()).files);
        for (const [i, bytes] of files.entries()) expect((await expectSound(bytes)).text).toHaveLength(expected[i]!);
        await app.startAgain();
      });
    }
  });
}

test('PDF to images works with every sample', async ({ app }) => {
  await app.needsPictures();
  for (const [sample, pages] of SAMPLES) {
    await test.step(sample, async () => {
      await open(app, 'pdf-to-images', sample);
      await app.page.getByLabel('Resolution').selectOption('96');
      await app.run(`Make ${pages} images`);
      const { files } = await app.zip();
      expect(Object.keys(files)).toHaveLength(pages);
      for (const bytes of Object.values(files)) expect([...bytes.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
      await app.startAgain();
    });
  }
});

test('a page of Chinese text stays readable', async ({ app }) => {
  await app.open('extract', pdf('chinese'));
  await app.button('Page 2').click();
  await app.run('Extract 1 page');
  const { bytes } = await app.file();
  expect(tags(await expectSound(bytes))).toEqual(['付款条件第二页']);
});
