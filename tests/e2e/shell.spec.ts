import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expectSound, tags } from '../check.ts';
import { expect, image, onPhone, pdf, test } from './app.ts';

/** Places on the page whose size comes from the document. On a phone they can be small, and a person zooms in. */
const OF_THE_DOCUMENT = /class="(answer|text-block)\b/;

/** What breaks the rules for accessibility. In the usual way, axe opens a second page, and the Android app cannot do that. */
async function broken(page: Page, leaveOut: string[] = []) {
  const axe = new AxeBuilder({ page }).setLegacyMode(onPhone).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']);
  for (const place of leaveOut) axe.exclude(place);
  const { violations } = await axe.analyze();
  return violations.filter(({ id, nodes }) => !(onPhone && id === 'target-size' && nodes.every(({ html }) => OF_THE_DOCUMENT.test(html))));
}

test('home: search in three languages, and drop files anywhere', async ({ app }) => {
  const { page } = app;
  await page.getByRole('searchbox').fill('cut');
  await expect(app.tools()).toHaveText(['Split', 'Crop']);
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByText('No tool matches that word')).toBeVisible();
  await page.getByRole('searchbox').fill('');
  await page.getByLabel('Language').selectOption('zh');
  await page.getByRole('searchbox').fill('旋转');
  await expect(app.tools()).toHaveText(['旋转']);
  await page.reload();
  await expect(page.getByRole('heading', { name: '处理 PDF，无需上传' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await app.drop(pdf('one'));
  await expect(page.getByRole('heading', { name: 'one.pdf' })).toBeVisible();
});

test('home: an open file shows only the tools that take it', async ({ app }) => {
  await app.add(image('photo.jpg'));
  await expect(app.tools()).toHaveText(['Merge', 'Organize pages', 'Make text searchable', 'Images', 'Scan to PDF']);
  await app.page.getByRole('button', { name: 'Images' }).click();
  await expect(app.page.getByText('1 file, 1 page')).toBeVisible();
  await app.page.goBack();
  await expect(app.page.getByRole('heading', { name: 'photo.jpg' })).toBeVisible();
});

test('no file gets lost when files arrive one after another', async ({ app }) => {
  await app.open('merge');
  const data = readFileSync(pdf('small')).toString('base64');
  await app.page.evaluate(async (text) => {
    const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    for (let i = 0; i < 40; i += 1) {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([bytes], `part ${i}.pdf`));
      document.querySelector('main')!.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
      // Different waits hit different moments between the drawing of the screen and the work after it.
      if (i % 4 === 1) await new Promise((resolve) => { setTimeout(resolve, i % 7); });
      if (i % 4 === 2) await new Promise((resolve) => { requestAnimationFrame(resolve); });
      if (i % 4 === 3) await new Promise((resolve) => { const channel = new MessageChannel(); channel.port1.onmessage = resolve; channel.port2.postMessage(0); });
    }
  }, data);
  await expect(app.page.getByText('40 files, 200 pages')).toBeVisible();
  await app.run('Merge 40 files');
  expect((await expectSound((await app.file()).bytes)).text).toHaveLength(200);
});

test('the Back button moves between tools with an open file', async ({ app }) => {
  const { page } = app;
  await app.open('extract', pdf('small'));
  for (const tool of ['pdf-to-images', 'images-to-pdf', 'split', 'merge']) await app.open(tool);
  await expect(app.button('Merge files')).toBeDisabled();
  for (const name of ['Split', 'Images', 'JPG or PNG', 'Extract pages']) {
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  }
  await expect(page.getByText('1 file, 5 pages')).toBeVisible();
});

test('a result goes straight to the next tool', async ({ app }) => {
  await app.open('split', pdf('small'));
  await app.button('Cut after page 2').click();
  await app.run('Split into 2 files');
  await app.button('Merge').click();
  await expect(app.page.getByText('2 files, 5 pages')).toBeVisible();
  await app.button('Move later: small 1-2.pdf').click();
  await app.run('Merge 2 files');
  expect(tags(await expectSound((await app.file()).bytes))).toEqual(['SMALL-3', 'SMALL-4', 'SMALL-5', 'SMALL-1', 'SMALL-2']);
});

test('works with the keyboard alone', async ({ app }) => {
  const { page } = app;
  await app.open('delete', pdf('small'));
  await expect(page.getByRole('heading', { name: 'Delete pages' })).toBeFocused();
  const tabTo = async (name: string) => {
    for (let i = 0; i < 40; i += 1) {
      await page.keyboard.press('Tab');
      if (await app.button(name).evaluate((element) => element === document.activeElement).catch(() => false)) return;
    }
    throw new Error(`Tab does not reach "${name}"`);
  };
  await tabTo('Page 4');
  await page.keyboard.press('Space');
  await tabTo('Delete 1 page');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Pages deleted' })).toBeFocused();
});

test('a job can be cancelled and started again', async ({ app }) => {
  await app.needsPictures();
  await app.open('pdf-to-images', pdf('long'));
  await app.page.getByLabel('Resolution').selectOption('300');
  await app.button('Make 240 images').click();
  await app.button('Cancel').click();
  await expect(app.button('Make 240 images')).toBeEnabled();
  await app.page.getByLabel('Pages', { exact: true }).fill('7');
  await app.run('Make 1 image');
  await expect(app.page.getByText('long 007.jpg')).toBeVisible();
});

test('reader: move, find and zoom', async ({ app }) => {
  const { page } = app;
  await app.open('read', pdf('long'));
  await expect(page.getByText('LONG-1', { exact: true })).toBeVisible();
  await page.keyboard.press('Control+f');
  await expect(page.getByLabel('Find in this file')).toBeFocused();
  await page.keyboard.type('LONG-120');
  await expect(page.getByText('1 / 1')).toBeVisible();
  await expect(page.getByLabel('Page', { exact: true })).toHaveValue('120');
  await page.getByLabel('Page', { exact: true }).fill('3');
  await page.keyboard.press('Enter');
  await expect(page.getByText('LONG-3', { exact: true })).toBeVisible();
  for (const wrong of ['abc', '2.5', '999']) {
    await page.getByLabel('Page', { exact: true }).fill(wrong);
    await page.keyboard.press('Enter');
  }
  await expect(page.getByText('LONG-3', { exact: true })).toBeVisible();
  await app.button('Zoom in').click();
});

test('reader: closing a long file while its pages still load leaves no errors', async ({ app }) => {
  const { page } = app;
  await app.open('read', pdf('long'));
  for (let i = 0; i < 8; i += 1) {
    await expect(page.locator('.pdfViewer .page').first()).toBeVisible();
    await page.goto('./#/');
    await expect(page.locator('.pdfViewer')).toHaveCount(0);
    // Only after the home page: WebKit loads the app again when the address stays the same.
    await page.goto('./#/read');
  }
  // Errors arrive a moment later. The fixture checks the console at the end.
  await page.waitForTimeout(500);
});

test('dark colors are there from the first picture on', async ({ app }) => {
  const { page } = app;
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    const watcher = new MutationObserver(() => {
      if (!document.querySelector('main')) return;
      watcher.disconnect();
      Object.assign(window, { firstTheme: document.documentElement.dataset.theme ?? 'none' });
    });
    watcher.observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await expect(page.locator('main')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { firstTheme: string }).firstTheme)).toBe('dark');
});

test('reader: prints every page', async ({ app }) => {
  test.skip(onPhone, 'The app gives the file to the print window of Android');
  await app.needsPictures();
  const { page } = app;
  await app.open('read', pdf('mixed'));
  await page.evaluate(() => { window.print = () => { document.title = `printed ${document.querySelectorAll('.print-pages img').length}`; }; });
  await app.button('Print').click();
  await expect(page).toHaveTitle('printed 4');
});

test('reader: works in a browser without the newest functions', async ({ app }) => {
  const { page } = app;
  await page.addInitScript(() => {
    for (const [owner, name] of [[Map.prototype, 'getOrInsertComputed'], [Math, 'sumPrecise'], [Promise, 'try'], [Uint8Array, 'fromBase64'], [Uint8Array.prototype, 'toHex']] as const) Reflect.deleteProperty(owner, name);
  });
  await page.reload();
  await app.open('read', pdf('chinese'));
  await expect(page.getByText('合同第一页')).toBeVisible();
});

test('phone: the tools of the editor fit, and a finger can draw', async ({ app }) => {
  const { page } = app;
  await page.setViewportSize({ width: 360, height: 740 });
  await app.open('sign', pdf('small'));
  await app.button('Check mark').click();
  await page.locator('.surface').click({ position: { x: 150, y: 60 } });
  await expect(page.locator('.mark')).toHaveCount(1);
  await app.run('Save the signed file');
  await expectSound((await app.file()).bytes);
});

const PHASE_4 = ['redact', 'edit-text', 'sign-certificate'];
const PHASE_5 = ['workflow', 'request-signatures', 'sign-request'];
const PHASE_3 = ['ocr', 'repair', 'scan', 'compare', 'word-to-pdf', 'any-to-pdf', 'pdf-to-word', 'pdf-to-excel', 'pdf-to-powerpoint', 'pdf-to-text', 'pdf-to-markdown', 'pdf-to-pdfa'];

test('the reader can be closed at any moment while a file opens', async ({ app }) => {
  const { page } = app;
  // A slow engine makes each moment long enough. An error in the console stops this test.
  await page.addInitScript(() => {
    const listen = Worker.prototype.addEventListener;
    Worker.prototype.addEventListener = function (this: Worker, type: string, then: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) {
      const late = (event: Event) => { setTimeout(() => { if (typeof then === 'function') then.call(this, event); else then.handleEvent(event); }, 40); };
      listen.call(this, type, type === 'message' ? late : then, options);
    };
  });
  await page.reload();
  await app.open('read', pdf('mixed'));
  await expect(page.locator('.pdfViewer .page').first()).toBeVisible();
  for (let wait = 0; wait <= 600; wait += 30) {
    await app.open('merge');
    await app.open('read');
    await page.waitForTimeout(wait);
  }
  await app.open('merge');
  await page.waitForTimeout(500);
});

test('phone: no sideways scrolling, in every language', async ({ app }) => {
  const { page } = app;
  test.setTimeout(90_000);
  // The tools for Office files ask for their pack.
  await page.context().setOffline(false);
  await page.setViewportSize({ width: 360, height: 740 });
  const width = onPhone ? await page.evaluate(() => screen.width) : 360;
  for (const lang of ['en', 'ms', 'zh']) {
    await page.locator('.top-end select').selectOption(lang);
    for (const tool of ['', 'merge', 'split', 'extract', 'organize', 'rotate', 'pdf-to-images', 'read', 'crop', 'compress', 'edit', 'fill-forms', 'create-forms', 'page-numbers', 'watermark', 'flatten', 'protect', 'unlock', 'sign', ...PHASE_3, ...PHASE_4, ...PHASE_5]) {
      await app.open(tool);
      if (tool === 'merge') await page.locator('input[type=file]').setInputFiles([pdf('mixed'), pdf('locked')]);
      if (tool === 'crop') await app.add(pdf('questions'));
      await page.waitForTimeout(150);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${lang} ${tool}`).toBeLessThanOrEqual(width);
    }
  }
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibility rules hold in ${colorScheme} mode`, async ({ app }) => {
    const { page } = app;
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const scan = async (name: string) => {
      const violations = await broken(page, ['.pdfViewer']);
      expect(violations.map((found) => `${name}: ${found.id} ${found.nodes.map((node) => node.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
    };
    await scan('home');
    await app.open('merge', pdf('small'), pdf('other'), pdf('locked'), pdf('damaged'));
    await scan('merge');
    await app.open('organize');
    await app.button('Page 1').click();
    await scan('organize');
    await app.open('split');
    await scan('split');
    await app.button('Cut after page 2').click();
    await app.run('Split into 2 files');
    await scan('result');
    await app.open('read', pdf('small'));
    await expect(page.getByText('SMALL-1')).toBeVisible();
    await scan('read');
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibility rules hold in the newer tools in ${colorScheme} mode`, async ({ app }) => {
    const { page } = app;
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const scan = async (name: string) => {
      const violations = await broken(page);
      expect.soft(violations.map((found) => `${name}: ${found.id} ${found.nodes.map((node) => node.html.slice(0, 160)).slice(0, 3).join(', ')}`)).toEqual([]);
    };
    await app.open('protect', pdf('questions'));
    await page.getByLabel(/Limit what readers can do/).check();
    await scan('protect');
    for (const tool of ['unlock', 'compress', 'flatten', 'page-numbers', 'watermark', 'crop', 'fill-forms', 'create-forms', 'edit', 'sign']) {
      await app.open(tool);
      await page.waitForTimeout(200);
      await scan(tool);
    }
    await app.button('Signature').click();
    await scan('signature');
    await page.getByRole('radio', { name: 'Type' }).check();
    await page.getByLabel('Your name').fill('Mei');
    await app.button('Put on the page').click();
    await scan('selected mark');
  });

  test(`accessibility rules hold in the tools for the text of a page in ${colorScheme} mode`, async ({ app }) => {
    await app.needsPictures();
    const { page } = app;
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const scan = async (name: string) => {
      const violations = await broken(page);
      expect.soft(violations.map((found) => `${name}: ${found.id} ${found.nodes.map((node) => node.html.slice(0, 160)).slice(0, 3).join(', ')}`)).toEqual([]);
    };
    await app.open('redact', pdf('contract-new'));
    await scan('redact');
    await page.getByLabel('Find text').fill('customer');
    await app.button('Mark all').click();
    await expect(page.getByText(/^\d+ places marked/)).toBeVisible();
    await page.getByRole('button', { name: 'Marked area' }).first().focus();
    await scan('marked places');
    await app.open('edit-text');
    await expect(page.locator('[data-text]').first()).toBeVisible();
    await scan('edit-text');
    await page.getByRole('button', { name: /^Text: 2\. The customer/ }).click();
    await scan('typing');
    await page.keyboard.type('引');
    await page.keyboard.press('Escape');
    await expect(page.getByText('Some words have another font')).toBeVisible({ timeout: 15_000 });
    await scan('changed text');
  });

  test(`accessibility rules hold in the workflows in ${colorScheme} mode`, async ({ app }) => {
    const { page } = app;
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const scan = async (name: string) => {
      const violations = await broken(page);
      expect.soft(violations.map((found) => `${name}: ${found.id} ${found.nodes.map((node) => node.html.slice(0, 160)).slice(0, 3).join(', ')}`)).toEqual([]);
    };
    await app.open('workflow');
    await scan('empty');
    for (const step of ['Merge', 'Delete pages', 'Watermark', 'Protect']) await app.button(step).click();
    await scan('steps with problems');
    await app.button(/^2/).click();
    await page.getByRole('textbox', { name: 'Pages' }).fill('1');
    await app.button(/^3/).click();
    await page.getByRole('textbox', { name: 'Text' }).fill('Copy');
    await page.getByLabel('Name of the workflow').fill('Copies');
    await app.button('Save workflow').click();
    await app.add(pdf('small'));
    await scan('run');
    await app.open('workflow');
    await scan('list');
  });

  test(`accessibility rules hold in the signature requests in ${colorScheme} mode`, async ({ app }) => {
    const { page } = app;
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const scan = async (name: string) => {
      const violations = await broken(page);
      expect.soft(violations.map((found) => `${name}: ${found.id} ${found.nodes.map((node) => node.html.slice(0, 160)).slice(0, 3).join(', ')}`)).toEqual([]);
    };
    await app.open('request-signatures', pdf('small'));
    await scan('empty');
    for (const [i, person] of ['Aminah', 'Ravi'].entries()) {
      if (i) await app.button('Add a person').click();
      await page.getByLabel(`Name of person ${i + 1}`).fill(person);
      for (const [step, tool] of ['Signature', 'Name', 'Date', 'Text', 'Check box'].entries()) {
        await page.locator('.palette').getByRole('button', { name: tool }).press('Enter');
        await page.locator('.surface').press('Enter');
        for (let move = 0; move < 12; move += 1) await page.keyboard.press(i ? 'Shift+ArrowRight' : 'Shift+ArrowLeft');
        for (let move = 0; move < step * 6; move += 1) await page.keyboard.press('Shift+ArrowUp');
      }
    }
    await page.getByLabel('They sign in this order').check();
    await scan('two people');
    await page.getByLabel('They sign in this order').uncheck();
    await app.run('Make the request');
    await scan('result');
    await app.passTo('sign-request');
    await scan('choose a person');
    await page.locator('.guide').getByRole('button', { name: 'Ravi' }).click();
    await scan('places');
    await app.button('Sign here').click();
    await page.getByRole('radio', { name: 'Type' }).check();
    await app.button('Put on the page').click();
    await scan('signed place');
  });

  test(`accessibility rules hold in the certificate tool in ${colorScheme} mode`, async ({ app }) => {
    const { page } = app;
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const scan = async (name: string) => {
      const violations = await broken(page);
      expect.soft(violations.map((found) => `${name}: ${found.id} ${found.nodes.map((node) => node.html.slice(0, 160)).slice(0, 3).join(', ')}`)).toEqual([]);
    };
    await app.open('sign-certificate', pdf('to-sign'));
    await app.button('Choose a certificate').click();
    const dialog = page.getByRole('dialog');
    await scan('open a certificate');
    await dialog.getByLabel('Make my own').check();
    await scan('make a certificate');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await app.chooseCertificate('rsa');
    await scan('a field of the file');
    await page.getByLabel('Where to sign').selectOption({ label: 'A new place' });
    await app.button('Place it on this page').click();
    await scan('a new place');
    await app.button('Choose another one').click();
    await scan('the last certificate again');
  });

  test(`accessibility rules hold in the conversion tools in ${colorScheme} mode`, async ({ app }) => {
    const { page } = app;
    test.setTimeout(90_000);
    await page.context().setOffline(false);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const scan = async (name: string) => {
      await page.waitForTimeout(200);
      const violations = await broken(page);
      expect.soft(violations.map((found) => `${name}: ${found.id} ${found.nodes.map((node) => node.html.slice(0, 160)).slice(0, 3).join(', ')}`)).toEqual([]);
    };
    for (const tool of PHASE_3) {
      await app.open(tool);
      await scan(`${tool}, start`);
    }
    await app.open('pdf-to-text', pdf('risky'));
    for (const tool of PHASE_3.filter((name) => !['scan', 'compare', 'word-to-pdf', 'any-to-pdf'].includes(name))) {
      await app.open(tool);
      await scan(tool);
    }
    await app.run('Make PDF/A');
    await scan('result with notes');
  });
}
