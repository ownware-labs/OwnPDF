import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { annotations, colorsAt, expectSound, pageDictionaries, tags } from '../check.ts';
import { expect, image, pdf, test, viewOf, type App } from './app.ts';

/** A window that shows the whole page, so each point of it can be pressed. */
test.use({ viewport: { width: 1280, height: 1500 } });

/** Drags over the open page. The points are shares of its width and height. */
async function drag(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  const box = (await page.locator('.page-sheet').boundingBox())!;
  const at = ([x, y]: [number, number]): [number, number] => [box.x + x * box.width, box.y + y * box.height];
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]));
  await page.mouse.move(...at(to), { steps: 4 });
  await page.mouse.up();
}
const click = (page: Page, at: [number, number]) => drag(page, at, at);
const tool = (app: App, name: string) => app.page.locator('.palette').getByRole('button', { name, exact: true });
const setColor = (app: App, value: string) => app.page.getByLabel('Color', { exact: true }).fill(value);

test('page numbers: text, first number, range and place', async ({ app }) => {
  await app.open('page-numbers', pdf('small'));
  await app.page.getByLabel('What to write').selectOption({ label: 'Page 1 of 9' });
  await app.page.getByLabel('First number').fill('10');
  await app.page.getByLabel('Pages with a number').fill('2-4');
  await app.page.getByLabel('Top right').check();
  await expect(app.page.locator('.marks text')).toHaveText(['Page 10 of 12', 'Page 11 of 12', 'Page 12 of 12']);
  await app.run('Add page numbers');
  const { name, bytes } = await app.file();
  const { text } = await expectSound(bytes);
  expect(name).toBe('small numbered.pdf');
  expect(text.map((page) => /Page \d+ of \d+/.exec(page)?.[0] ?? null)).toEqual([null, 'Page 10 of 12', 'Page 11 of 12', 'Page 12 of 12', null]);
});

test('page numbers: Chinese words, several files', async ({ app }) => {
  await app.open('page-numbers', pdf('small'), pdf('mixed'));
  await app.page.getByLabel('What to write').selectOption({ label: 'My own text' });
  await app.page.getByLabel('Your text').fill('第 {n} 页');
  await app.run('Add page numbers');
  const { files } = await app.zip();
  expect(Object.keys(files)).toEqual(['small numbered.pdf', 'mixed numbered.pdf']);
  const facts = await expectSound(files['mixed numbered.pdf']!);
  expect(facts.text.map((page) => page.replaceAll(' ', '').includes('页'))).toEqual([true, true, true, true]);
  expect(facts.text[3]!.replaceAll(' ', '')).toContain('第4页');
});

test('letters of many languages', async ({ app }) => {
  const names = ['Łukasz Żółć', 'İğnel Şahin', 'Dvořák Čapek', 'Nguyễn Thị', 'Αλέξης Ωνάσης', 'Їжак Ґудзь', '東京 とうきょう', 'Émile 陈'];
  await app.open('watermark', pdf('one'));
  await app.page.getByRole('textbox', { name: 'Text' }).fill(names.join('\n'));
  await app.page.getByLabel('Letter size').fill('20');
  for (const font of ['Plain', 'Handwriting']) {
    await app.page.getByLabel('Font').selectOption({ label: font });
    await app.run('Add watermark');
    const { text } = await expectSound((await app.file()).bytes);
    for (const name of names) expect(text[0]!.replaceAll(' ', ''), font).toContain(name.normalize('NFC').replaceAll(' ', ''));
    await app.button('Back to the pages').click();
  }
});

test('a letter that no font has stops the work with its name', async ({ app }) => {
  await app.open('watermark', pdf('small'));
  await app.page.getByRole('textbox', { name: 'Text' }).fill('ห้าม');
  await app.button('Add watermark').click();
  await expect(app.page.getByRole('alert')).toContainText('No font here has one of the letters');
  await expect(app.page.getByRole('alert')).toContainText('ห');
});

test('watermark: every corner of unusual pages, over and under', async ({ app }) => {
  await app.open('watermark', pdf('boxes'));
  await app.page.getByRole('radio', { name: 'Picture' }).check();
  const chooser = app.page.waitForEvent('filechooser');
  await app.button('Choose a picture').click();
  await (await chooser).setFiles(image('photo.jpg'));
  await app.page.getByLabel('Strength').fill('100');
  await app.page.getByLabel('Angle').selectOption('0');
  await app.page.getByLabel('Width, % of the page').fill('20');
  await app.page.getByLabel('Top left').check();
  await expect(app.page.locator('.marks image')).toHaveCount(5);
  await app.run('Add watermark');
  const { bytes } = await app.file();
  await expectSound(bytes);
  // The picture covers the red square in the upper left corner of each page. The other squares stay.
  const near = 0.02;
  for (const page of [1, 2, 3, 4, 5]) {
    const colors = await colorsAt(bytes, page, [[1 - near, near], [1 - near, 1 - near], [near, 1 - near], [0.5, 0.5]]);
    expect(colors, `page ${page}`).toEqual(['green', 'dark', 'blue', 'white']);
  }
  // The boxes and the unit of each page come back.
  const [first, second, third, fourth] = await pageDictionaries(bytes);
  expect(first).toMatchObject({ '/TrimBox': [50, 60, 500, 700], '/BleedBox': [20, 20, 580, 780] });
  expect(second).toMatchObject({ '/TrimBox': [150, 200, 450, 600], '/CropBox': [80, 150, 500, 650] });
  expect(third).toMatchObject({ '/UserUnit': 2 });
  expect(fourth).toMatchObject({ '/CropBox': [50, -100, 900, 1000] });
});

test('edit: text in place, Chinese text, undo and redo', async ({ app }) => {
  const { page } = app;
  await app.open('edit', pdf('small'));
  await expect(app.button('Save the changes')).toBeDisabled();
  await tool(app, 'Text').click();
  await click(page, [0.2, 0.6]);
  await page.keyboard.type('Hello 合同');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second line');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mark text')).toHaveText(['Hello 合同', 'Second line']);
  await page.getByLabel('Letter size').fill('24');
  await app.button('Undo').click();
  await app.button('Redo').click();
  await app.button('Next page').click();
  await tool(app, 'Text').click();
  await click(page, [0.5, 0.5]);
  await page.keyboard.type('Gone');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Text: Gone' }).focus();
  await page.keyboard.press('Delete');
  await app.run('Save the changes');
  const { text } = await expectSound((await app.file()).bytes);
  expect(text[0]!.replace(/\s+/g, ' ')).toMatch(/Hello ?合同 ?Second line/);
  expect(text.join()).not.toContain('Gone');
  expect(text[0]).toContain('Line 12 of page 1');
});

test('edit: shapes, drawing, highlight and comment lie where the user put them', async ({ app }) => {
  const { page } = app;
  await app.open('edit', pdf('mixed'));
  await app.button('Next page').click();
  await tool(app, 'Rectangle').click();
  await setColor(app, '#ff0000');
  await page.getByLabel('Fill the shape').check();
  await page.getByLabel('Fill color').fill('#0000ff');
  await drag(page, [0.1, 0.7], [0.3, 0.9]);
  await tool(app, 'Highlight').click();
  await setColor(app, '#00ff00');
  await drag(page, [0.6, 0.7], [0.9, 0.9]);
  await tool(app, 'Highlight').click();
  await tool(app, 'Draw').click();
  await setColor(app, '#ff0000');
  await page.getByLabel('Line width').fill('30');
  await drag(page, [0.4, 0.6], [0.5, 0.6]);
  await tool(app, 'Draw').click();
  await tool(app, 'Comment').click();
  await click(page, [0.95, 0.05]);
  await page.getByLabel('Comment text').fill('Please check 请检查');
  await app.run('Save the changes');
  const { bytes } = await app.file();
  await expectSound(bytes);
  expect(await colorsAt(bytes, 2, [[0.2, 0.8], [0.75, 0.8], [0.45, 0.6], [0.5, 0.95]])).toEqual(['blue', 'green', 'red', 'white']);
  const notes = (await annotations(bytes)).map((list) => list.filter((entry) => entry.type === 'Text').map((entry) => entry.contents));
  expect(notes).toEqual([[], ['Please check 请检查'], [], []]);
});

test('edit: move, resize and copy with the mouse and the keyboard', async ({ app }) => {
  const { page } = app;
  await app.open('edit', pdf('small'));
  await tool(app, 'Rectangle').click();
  await page.getByLabel('Fill the shape').check();
  await page.getByLabel('Fill color').fill('#0000ff');
  await setColor(app, '#0000ff');
  await drag(page, [0.1, 0.8], [0.2, 0.85]);
  await drag(page, [0.15, 0.82], [0.55, 0.82]);
  const corner = (await page.locator('.corner').boundingBox())!;
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(corner.x + 60, corner.y + 90, { steps: 4 });
  await page.mouse.up();
  await app.button('Put on every page').click();
  await app.run('Save the changes');
  const { bytes } = await app.file();
  await expectSound(bytes);
  for (const number of [1, 5]) expect(await colorsAt(bytes, number, [[0.12, 0.82], [0.55, 0.82], [0.62, 0.9]]), `page ${number}`).toEqual(['white', 'blue', 'blue']);
});

test('edit: works without a mouse', async ({ app }) => {
  const { page } = app;
  await app.open('edit', pdf('one'));
  await tool(app, 'Text').focus();
  await page.keyboard.press('Enter');
  await page.locator('.surface').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Keyboard only');
  await page.keyboard.press('Escape');
  const mark = page.getByRole('button', { name: 'Text: Keyboard only' });
  await mark.focus();
  // Two steps are 20 points.
  const scale = (await page.locator('.page-sheet').boundingBox())!.width / 595.28;
  const before = (await mark.boundingBox())!.y;
  await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('Shift+ArrowUp');
  expect((await mark.boundingBox())!.y).toBeLessThan(before - 20 * scale * 0.9);
  await app.run('Save the changes');
  expect((await expectSound((await app.file()).bytes)).text[0]).toContain('Keyboard only');
});

test('edit: marks belong to one file', async ({ app }) => {
  await app.open('edit', pdf('small'));
  await tool(app, 'Rectangle').click();
  await click(app.page, [0.5, 0.5]);
  await expect(app.page.locator('.mark')).toHaveCount(1);
  await app.add(pdf('other'));
  await expect(app.page.locator('.mark')).toHaveCount(0);
});

test('sign: drawn, typed and from a picture', async ({ app }) => {
  const { page } = app;
  await app.open('sign', pdf('other'));
  await tool(app, 'Signature').click();
  const pad = (await page.locator('.pad').boundingBox())!;
  await page.mouse.move(pad.x + 40, pad.y + 60);
  await page.mouse.down();
  await page.mouse.move(pad.x + 200, pad.y + 120, { steps: 8 });
  await page.mouse.move(pad.x + 300, pad.y + 40, { steps: 8 });
  await page.mouse.up();
  await app.button('Put on the page').click();
  await expect(page.locator('.mark path')).toHaveCount(1);
  await app.button('Next page').click();
  await tool(app, 'Signature').click();
  await app.button('Use the last one again').click();
  await tool(app, 'Initials').click();
  await page.getByRole('radio', { name: 'Type' }).check();
  await page.getByLabel('Your name').fill('J.K. 李');
  await page.getByRole('radio', { name: 'Elegant writing' }).check();
  await app.button('Put on the page').click();
  await app.button('Next page').click();
  await tool(app, 'Date').click();
  await click(page, [0.2, 0.6]);
  await tool(app, 'Signature').click();
  await page.getByRole('radio', { name: 'Picture' }).check();
  const chooser = page.waitForEvent('filechooser');
  await app.button('Choose a picture').click();
  await (await chooser).setFiles(image('photo.jpg'));
  await expect(page.locator('.mark image')).toHaveCount(1);
  await app.run('Save the signed file');
  const { bytes } = await app.file();
  const { text } = await expectSound(bytes);
  expect(text[1]!.replaceAll(' ', '')).toContain('J.K.李');
  expect(text[2]).toMatch(/[A-Z][a-z]{2} \d{1,2}, 20\d\d/);
  expect(tags({ text, sizes: [], outline: [], title: '' })).toEqual(['OTHER-1', 'OTHER-2', 'OTHER-3']);
});

test('create a form, then fill it in', async ({ app }, info) => {
  const { page } = app;
  await app.open('create-forms', pdf('one'));
  await tool(app, 'Text field').click();
  await drag(page, [0.1, 0.6], [0.5, 0.63]);
  await page.getByLabel('Field name').fill('Full.name');
  await page.getByLabel('Must be filled in').check();
  await tool(app, 'Check box').click();
  await click(page, [0.2, 0.7]);
  await click(page, [0.3, 0.7]);
  await tool(app, 'Check box').click();
  await tool(app, 'Choose one').click();
  await click(page, [0.3, 0.8]);
  await page.getByLabel('Choices').fill('Red\n绿色\nBlue');
  await tool(app, 'List').click();
  await click(page, [0.7, 0.8]);
  await page.getByLabel('Choices').fill('Only one');
  await app.button('Save the form').click({ trial: true, timeout: 500 }).catch(() => undefined);
  await expect(page.getByText('Write at least two choices for each list and each group')).toBeVisible();
  await page.getByLabel('Choices').fill('Malaysia\n日本');
  await app.run('Save the form');
  const { bytes } = await app.file();
  await expectSound(bytes);
  const fields = (await annotations(bytes))[0]!;
  expect(fields.map((field) => [field.type, field.name])).toEqual([['Tx', 'Full name'], ['Btn', 'Check 1'], ['Btn', 'Check 2'], ['Btn', 'Question 1'], ['Btn', 'Question 1'], ['Btn', 'Question 1'], ['Ch', 'List 1']]);
  expect(fields[0]!.required).toBe(true);
  expect(fields[6]!.options).toEqual(['Malaysia', '日本']);
  const path = info.outputPath('new form.pdf');
  writeFileSync(path, bytes);
  await app.startAgain();
  await app.open('fill-forms', path);
  await page.getByLabel('Full name').fill('Lim 林');
  await page.getByLabel('List 1').selectOption('日本');
  await app.run('Save the answers');
  const filled = (await annotations((await app.file()).bytes))[0]!;
  expect([filled[0]!.value, filled[6]!.value]).toEqual(['Lim 林', ['日本']]);
});

test.describe('in a small window', () => {
  test.use({ viewport: { width: 900, height: 600 } });

  test('sign and edit: a new signature or picture is in view', async ({ app }) => {
    const { page } = app;
    const inView = async () => {
      const [stage, mark] = [(await page.locator('.stage').boundingBox())!, (await page.locator('.mark').last().boundingBox())!];
      return mark.y >= stage.y && mark.y + mark.height <= Math.min(stage.y + stage.height, (await viewOf(page)).height);
    };
    await app.open('sign', pdf('one'));
    await tool(app, 'Signature').click();
    await page.getByRole('radio', { name: 'Type' }).check();
    await page.getByLabel('Your name').fill('Mei');
    await app.button('Put on the page').click();
    await expect.poll(inView).toBe(true);
    await page.locator('.stage').evaluate((stage) => stage.scrollTo(0, 0));
    const chooser = page.waitForEvent('filechooser');
    await tool(app, 'Picture').click();
    await (await chooser).setFiles(image('photo.jpg'));
    await expect(page.locator('.mark')).toHaveCount(2);
    await expect.poll(inView).toBe(true);
  });

  test('edit: a mark lands under the pointer after scrolling and zooming', async ({ app }) => {
    const { page } = app;
    await app.open('edit', pdf('small'));
    await app.button('Zoom in').click();
    await app.button('Zoom in').click();
    await page.locator('.stage').evaluate((stage) => { stage.scrollIntoView(); stage.scrollTo(stage.scrollWidth, stage.scrollHeight); });
    await tool(app, 'Rectangle').click();
    await page.getByLabel('Fill the shape').check();
    await page.getByLabel('Fill color').fill('#ff0000');
    const [stage, sheet] = [(await page.locator('.stage').boundingBox())!, (await page.locator('.page-sheet').boundingBox())!];
    const [x, y] = [stage.x + stage.width / 2, Math.min(stage.y + stage.height, 600) - 120];
    await page.mouse.move(x - 40, y - 30);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 30, { steps: 4 });
    await page.mouse.up();
    await app.run('Save the changes');
    const { bytes } = await app.file();
    const spot: [number, number] = [(x - sheet.x) / sheet.width, (y - sheet.y) / sheet.height];
    expect(await colorsAt(bytes, 1, [spot, [spot[0], spot[1] - 0.1]])).toEqual(['red', 'white']);
  });
});
