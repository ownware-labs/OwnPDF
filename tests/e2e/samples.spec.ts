import { expectSound, tags } from '../check.ts';
import { USER_PASSWORD } from '../fixtures/make.ts';
import { App, expect, pdf, test } from './app.ts';
import { signaturesOf } from '../signatures.ts';
import { expectOffice } from './officeFiles.ts';

/** Every tool with every kind of sample. The network is off and every new PDF must pass "qpdf --check". */

const SAMPLES: [string, number][] = [['small', 5], ['long', 240], ['scanned', 3], ['chinese', 2], ['mixed', 4], ['form', 2], ['wrong-table', 5], ['locked', 5], ['questions', 2], ['boxes', 5], ['shared', 3]];

/** One test opens eleven files. The slowest tools need about ten seconds for each in WebKit on Linux. */
const EVERY_SAMPLE = 200_000;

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
  async 'edit-text'(app, pages) {
    await app.needsPictures();
    const texts = app.page.locator('[data-text]');
    const blank = app.page.getByText('This page has no text that can be changed.');
    await expect(texts.first().or(blank)).toBeVisible();
    // Two of the samples have pictures only. A tool without work must not make a file.
    if (await blank.isVisible()) {
      await expect(app.button('Save the changes')).toBeDisabled();
      return [];
    }
    await texts.first().focus();
    await app.page.keyboard.press('Enter');
    await app.page.keyboard.type(' 2');
    await app.run('Save the changes');
    return [pages];
  },
  async redact(app, pages) {
    await app.needsPictures();
    await app.button('Mark this whole page').click();
    await app.run('Remove what is marked');
    return [pages];
  },
  async compress(app, pages) {
    await app.run('Compress');
    return [pages];
  },
  async repair(app, pages) {
    await app.run('Repair');
    return [pages];
  },
  async 'pdf-to-pdfa'(app, pages) {
    await app.run('Make PDF/A');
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
  async 'sign-certificate'(app, pages) {
    // The tool remembers the certificate from one file to the next.
    if (await app.button('Choose a certificate').isVisible()) await app.chooseCertificate('rsa');
    await app.button('Place it on this page').click();
    await app.run('Sign the file');
    return [pages];
  },
  // The request goes to the person who signs, in the same test.
  async 'request-signatures'(app, pages) {
    await app.page.getByLabel('Name of person 1').fill('Aminah Yusof');
    await app.page.locator('.palette').getByRole('button', { name: 'Signature' }).press('Enter');
    await app.page.locator('.surface').press('Enter');
    await app.run('Make the request');
    await app.passTo('sign-request');
    await app.button('Sign here').click();
    await app.page.getByRole('radio', { name: 'Type' }).check();
    await app.button('Put on the page').click();
    await app.run('Save the signed file');
    return [pages];
  },
};
/** What some tools promise beyond a sound file. */
const PROMISES: Record<string, (bytes: Uint8Array) => Promise<void>> = {
  async 'sign-certificate'(bytes) {
    expect((await signaturesOf(bytes)).map(({ name, whole }) => [name, whole])).toEqual([['Aminah Yusof', true]]);
  },
  async 'request-signatures'(bytes) {
    expect((await expectSound(bytes)).text[0]).toContain('Aminah Yusof');
    expect(new TextDecoder('latin1').decode(bytes)).not.toContain('ownpdf-');
  },
};

for (const [tool, job] of Object.entries(JOBS)) {
  test(`${tool} works with every sample`, async ({ app }) => {
    test.setTimeout(EVERY_SAMPLE);
    for (const [sample, pages] of SAMPLES) {
      await test.step(sample, async () => {
        await open(app, tool, sample);
        const expected = await job(app, pages);
        if (!expected.length) return;
        const files = expected.length === 1 ? [(await app.file()).bytes] : Object.values((await app.zip()).files);
        for (const [i, bytes] of files.entries()) {
          expect((await expectSound(bytes)).text).toHaveLength(expected[i]!);
          await PROMISES[tool]?.(bytes);
        }
        await app.startAgain();
      });
    }
  });
}

/** Files for Office have no pages to count, so the first word of the first page must be in the right part of the file. */
const EXPORTS: [string, string, string | null][] = [['pdf-to-word', 'Make Word document', 'word/document.xml'], ['pdf-to-excel', 'Make Excel file', 'xl/worksheets/sheet1.xml'], ['pdf-to-powerpoint', 'Make slides', 'ppt/slides/slide1.xml'], ['pdf-to-text', 'Make text file', null], ['pdf-to-markdown', 'Make Markdown file', null]];
const FIRST_WORDS: Record<string, string> = { small: 'SMALL-1', locked: 'SMALL-1', 'wrong-table': 'SMALL-1', long: 'LONG-1', chinese: '合同第一页', form: 'FORM-1' };

for (const [tool, action, part] of EXPORTS) {
  test(`${tool} works with every sample`, async ({ app }) => {
    test.setTimeout(EVERY_SAMPLE);
    if (['pdf-to-word', 'pdf-to-powerpoint'].includes(tool)) await app.needsPictures();
    for (const [sample] of SAMPLES) {
      await test.step(sample, async () => {
        await open(app, tool, sample);
        if (tool === 'pdf-to-excel') await app.page.getByLabel(/^The whole text of each page/).check();
        // These two samples have only pictures and drawings.
        if (['scanned', 'boxes'].includes(sample) && tool !== 'pdf-to-powerpoint') {
          await app.button(action).click();
          await expect(app.page.getByRole('alert')).toContainText('This file has no text');
          await app.button(`Remove: ${sample}.pdf`).click();
          return;
        }
        await app.run(action);
        const { bytes } = await app.file();
        const text = part ? (await expectOffice(app, bytes))[part]! : new TextDecoder().decode(bytes);
        expect(text.length).toBeGreaterThan(4);
        expect(text).toContain(FIRST_WORDS[sample] ?? '');
        await app.startAgain();
      });
    }
  });
}

test('PDF to images works with every sample', async ({ app }) => {
  test.setTimeout(EVERY_SAMPLE);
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
