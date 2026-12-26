import { readFileSync, writeFileSync } from 'node:fs';
import { expectSound, readPdf, tags } from '../check.ts';
import { USER_PASSWORD } from '../fixtures/make.ts';
import { qpdf } from '../qpdf.ts';
import { App, expect, image, pdf, test } from './app.ts';

/** Workflows: make, run, keep and pass on. */

/** Adds steps by the names of their tools. A function fills in the settings of the step before it. */
async function build(app: App, name: string, ...steps: (string | (() => Promise<unknown>))[]): Promise<void> {
  await app.open('workflow');
  await expect(app.page.getByRole('heading', { level: 1 })).toHaveText(/^(New workflow|Workflows)$/);
  if (await app.button('New workflow').isVisible()) await app.button('New workflow').click();
  for (const step of steps) await (typeof step === 'string' ? app.button(step).click() : step());
  await app.page.getByLabel('Name of the workflow').fill(name);
  await app.button('Save workflow').click();
  await expect(app.page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
}
const pages = (app: App, text: string) => () => app.page.getByRole('textbox', { name: 'Pages' }).fill(text);
const RUN = 'Run the workflow';

test('several files go through several tools, and the password is asked for at each run', async ({ app }) => {
  const { page } = app;
  await build(app, 'Month end', 'Merge', 'Delete pages', pages(app, '2-3'), 'Page numbers', 'Protect');
  await app.add(pdf('small'), pdf('other'));
  await expect(app.button(RUN)).toBeDisabled();
  await app.button('Move later: small.pdf').click();
  await page.getByLabel('Password', { exact: true }).fill('k 1');
  await page.getByLabel('Repeat the password').fill('k 1');
  await app.run(RUN);
  await expect(page.locator('.note')).toHaveCount(0);
  const { name, bytes } = await app.file();
  expect(name).toBe('other protected.pdf');
  const facts = await expectSound(bytes, 'k 1');
  expect(tags(facts)).toEqual(['OTHER-1', 'SMALL-1', 'SMALL-2', 'SMALL-3', 'SMALL-4', 'SMALL-5']);
  expect(facts.text[5]).toMatch(/ 6$/);
  await expect(readPdf(bytes)).rejects.toThrow('password');
});

test('a stop between two steps starts no other job', async ({ app }) => {
  const { page } = app;
  await build(app, 'Two steps', 'Merge', 'Compress');
  await app.add(pdf('small'), pdf('other'));
  // That moment is short, so the page itself presses "Cancel" when the file of the first step opens.
  await page.evaluate(() => {
    const post = Worker.prototype.postMessage as (this: Worker, ...rest: unknown[]) => void;
    document.body.dataset.jobs = '0';
    Worker.prototype.postMessage = function (this: Worker, ...rest: unknown[]) {
      const { type, id } = rest[0] as { type?: string; id?: string };
      if (type === 'run') document.body.dataset.jobs = String(Number(document.body.dataset.jobs) + 1);
      if (type === 'open' && id?.startsWith('step-file')) [...document.querySelectorAll('button')].find((button) => button.textContent === 'Cancel')!.click();
      post.apply(this, rest);
    };
  });
  await app.button(RUN).click();
  await expect(app.button('Cancel')).toBeHidden();
  await expect(app.button(RUN)).toBeEnabled();
  await expect(page.locator('body')).toHaveAttribute('data-jobs', '1');
});

test('it stays after a reload, and can be changed, deleted and brought back', async ({ app }) => {
  const { page } = app;
  await build(app, 'Upright', 'Rotate', () => page.getByLabel('Turn').selectOption('Upside down'));
  await page.reload();
  await app.add(pdf('small'));
  await app.run(RUN);
  expect((await expectSound((await app.file()).bytes)).sizes[0]).toEqual([595, 842]);
  await page.goto('./#/');
  await app.button('Upright').click();
  await expect(page.getByRole('heading', { name: 'Upright' })).toBeVisible();

  await app.open('workflow');
  await app.button('Change: Upright').click();
  await page.getByLabel('Turn').selectOption('A quarter to the right');
  await pages(app, '1')();
  await app.button('Extract pages').click();
  await expect(app.button('Save workflow')).toBeDisabled();
  await pages(app, '1-2')();
  await app.button('Move earlier: Extract pages').click();
  await page.getByLabel('Name of the workflow').fill('First two');
  await app.button('Save workflow').click();
  // The open file stays from one tool to the next.
  await expect(page.getByText('1 file, 5 pages')).toBeVisible();
  await app.run(RUN);
  const { name, bytes } = await app.file();
  expect(name).toBe('small rotated.pdf');
  expect((await expectSound(bytes)).sizes).toEqual([[842, 595], [595, 842]]);

  await app.open('workflow');
  await expect(page.locator('.saved li')).toHaveCount(1);
  await app.button('Delete: First two').click();
  await app.button('Undo').click();
  await expect(app.button('Delete: First two')).toBeVisible();
  await page.reload();
  await expect(app.button('Delete: First two')).toBeVisible();
  await app.button('Delete: First two').click();
  await expect(page.getByText('"First two" is deleted.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'New workflow' })).toBeVisible();
});

test('a tool for one file runs once for each file', async ({ app }) => {
  await build(app, 'Ends', 'Extract pages', pages(app, '1'), 'Watermark', () => app.page.getByRole('textbox', { name: 'Text' }).fill('Copy'));
  await app.add(pdf('small'), pdf('other'), pdf('chinese'));
  await app.run(RUN);
  const { name, files } = await app.zip();
  expect(name).toBe('Ends.zip');
  expect(Object.keys(files)).toEqual(['small marked.pdf', 'other marked.pdf', 'chinese marked.pdf']);
  for (const bytes of Object.values(files)) expect((await expectSound(bytes)).text).toEqual([expect.stringMatching(/Copy$/)]);
});

test('an error names the step, and nothing is saved', async ({ app }) => {
  const { page } = app;
  await build(app, 'Late', 'Compress', 'Extract pages', pages(app, '4'));
  await app.add(pdf('small'), pdf('one'));
  await app.button(RUN).click();
  await expect(page.getByRole('alert')).toContainText('Step 2 of 2: ');
  await expect(app.button('Download')).toHaveCount(0);
  await app.button('Remove: one.pdf').click();
  await app.run(RUN);
  expect(tags(await expectSound((await app.file()).bytes))).toEqual(['SMALL-4']);
});

test('a run can be cancelled and started again', async ({ app }) => {
  await app.needsPictures();
  const { page } = app;
  await build(app, 'Pictures', 'Page numbers', 'JPG or PNG', () => page.getByLabel('Resolution').selectOption('300'));
  await app.add(pdf('long'));
  await app.button(RUN).click();
  await expect(page.getByText('Step 2 of 2')).toBeVisible();
  await app.button('Cancel').click();
  await expect(app.button(RUN)).toBeEnabled();
  await app.button('Remove: long.pdf').click();
  await app.add(pdf('one'));
  await app.run(RUN);
  expect((await app.file()).name).toMatch(/\.jpg$/);
});

test('pictures become a PDF, and a step without work lets the file go on', async ({ app }) => {
  await app.needsPictures();
  await build(app, 'Photos', 'Images', 'Merge', 'Page numbers');
  await app.add(image('photo.jpg'), image('drawing.bmp'));
  await app.run(RUN);
  expect((await expectSound((await app.file()).bytes)).text).toEqual(['1', '2']);
  await app.startAgain();
  await build(app, 'Text', 'Make text searchable', 'Split', () => app.page.getByLabel('Pages in each file').fill('9'));
  await app.add(pdf('small'));
  await app.run(RUN);
  await expect(app.page.getByText('This file already has text.')).toBeVisible();
  expect((await expectSound((await app.file()).bytes)).text).toHaveLength(5);
});

test('a watermark picture is part of the workflow, also in its file', async ({ app }) => {
  const { page } = app;
  const choose = async (button: string | RegExp, file: string) => {
    const waiting = page.waitForEvent('filechooser');
    await app.button(button).click();
    await (await waiting).setFiles(file);
  };
  await build(app, 'Logo', 'Watermark', async () => {
    await page.getByRole('radio', { name: 'Picture' }).check();
    await choose('Choose a picture', image('photo.jpg'));
    await expect(page.getByText('Choose a picture', { exact: true })).toHaveCount(0);
  }, 'Protect');
  await page.reload();
  const withPicture = async () => {
    await app.add(pdf('one'));
    await page.getByLabel('Password', { exact: true }).fill('k');
    await page.getByLabel('Repeat the password').fill('k');
    await app.run(RUN);
    const { bytes } = await app.file();
    await expectSound(bytes, 'k');
    expect((await qpdf({ 'in.pdf': bytes }, ['--password=k', '--json', 'in.pdf'])).text).toContain('"/Subtype": "/Image"');
  };
  await withPicture();

  await app.open('workflow');
  const waiting = page.waitForEvent('download');
  await app.button('Save as a file: Logo').click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe('Logo.workflow.json');
  const text = readFileSync(await download.path(), 'utf8');
  expect(JSON.parse(text).steps.map((step: { tool: string }) => step.tool)).toEqual(['watermark', 'protect']);
  await app.button('Delete: Logo').click();
  await page.reload();
  const file = test.info().outputPath('Logo.workflow.json');
  writeFileSync(file, text);
  await choose('Open a workflow file', file);
  await app.button(/^Logo/).click();
  await withPicture();
});

test('a workflow file that is not right does no harm', async ({ app }) => {
  const { page } = app;
  await app.open('workflow');
  const file = (name: string, text: string) => { const path = test.info().outputPath(name); writeFileSync(path, text); return path; };
  await app.drop(file('a.json', '{"format":"other"}'));
  await expect(page.getByRole('alert')).toContainText('This is not a workflow file of OwnPDF');
  await app.drop(pdf('small'));
  await expect(page.getByRole('alert')).toContainText('This is not a workflow file of OwnPDF');
  await app.drop(file('b.json', JSON.stringify({ format: 'ownpdf-workflow', version: 1, name: 'B', steps: [{ tool: 'future', options: {}, pages: '', turn: 0 }] })));
  await expect(page.getByRole('alert')).toContainText('does not have one of the steps');
  await app.drop(file('c.json', JSON.stringify({ format: 'ownpdf-workflow', version: 1, name: '<b>C</b>', steps: [{ tool: 'compress', options: {}, pages: '', turn: 0 }] })));
  await expect(app.button(/^<b>C<\/b>/)).toBeVisible();
  await page.goto('./#/workflow/0000');
  await expect(page.getByRole('heading', { name: 'Workflows' })).toBeVisible();
});

test('a browser without a store says so, and the workflow still works', async ({ app }) => {
  const { page } = app;
  await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { get: () => { throw new DOMException('no', 'SecurityError'); } }); });
  await page.reload();
  await app.open('workflow');
  await app.button('Compress').click();
  await page.getByLabel('Name of the workflow').fill('Short');
  await app.button('Save workflow').click();
  await expect(page.getByRole('alert')).toContainText('This browser window cannot store the workflow');
  await app.button(/^Short/).click();
  await app.add(pdf('small'));
  await app.run(RUN);
  await expectSound((await app.file()).bytes);
});

test('the list offers only what fits, and the work on a workflow is not lost', async ({ app }) => {
  const { page } = app;
  await app.open('workflow');
  await app.button('JPG or PNG').click();
  await expect(page.locator('.next-step .tool > span:last-child')).toHaveText(['Merge', 'Make text searchable', 'Images', 'Scan to PDF']);
  await app.button('Images').click();
  await app.button('Remove: JPG or PNG').click();
  await app.button('Compress').click();
  await app.button('Move earlier: Compress').click();
  await expect(page.getByText('This step cannot come after the one before it').first()).toBeVisible();
  await expect(app.button('Save workflow')).toBeDisabled();
  await page.goto('./#/');
  await app.open('workflow');
  await expect(page.locator('.steps .name')).toHaveCount(2);
  // A file on the home page shows the saved workflows that take it.
  await app.button('Move later: Compress').click();
  await page.getByLabel('Name of the workflow').fill('Album');
  await app.button('Save workflow').click();
  await expect(page.getByRole('heading', { name: 'Album' })).toBeVisible();
  await page.goto('./#/');
  await app.add(image('photo.jpg'));
  await expect(app.tools().last()).toHaveText('Album');
});

test('"is deleted" shows only when the browser has deleted the workflow', async ({ app }) => {
  const { page } = app;
  await build(app, 'Upright', 'Rotate');
  await app.open('workflow');
  await page.evaluate(() => { IDBObjectStore.prototype.delete = () => { throw new DOMException('no', 'UnknownError'); }; });
  await app.button('Delete: Upright').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('"Upright" is deleted.')).toHaveCount(0);
  await page.reload();
  await expect(app.button('Delete: Upright')).toBeVisible();
});

test('a workflow works with every sample', async ({ app }) => {
  test.setTimeout(100_000);
  const { page } = app;
  await build(app, 'All', 'Rotate', 'Page numbers', 'Compress');
  for (const [sample, count] of [['small', 5], ['long', 240], ['scanned', 3], ['chinese', 2], ['mixed', 4], ['form', 2], ['wrong-table', 5], ['locked', 5], ['questions', 2], ['boxes', 5], ['shared', 3]] as const) {
    await test.step(sample, async () => {
      await app.add(pdf(sample));
      if (sample === 'locked') {
        await page.getByLabel('Password').fill(USER_PASSWORD);
        await app.button('Open file').click();
      }
      await app.run(RUN);
      if (sample === 'locked') await expect(page.getByText('The new file has no password.')).toBeVisible();
      const { text } = await expectSound((await app.file()).bytes);
      expect(text).toHaveLength(count);
      expect(text.at(-1)).toMatch(new RegExp(`${count}$`));
      await app.startAgain();
    });
  }
});
