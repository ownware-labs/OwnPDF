import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { expect, test as base, type Download, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { KEY_PASSWORD } from '../fixtures/certificates.ts';
import { CERTIFICATES, FILES, IMAGES } from '../fixtures/make.ts';
import { onPhone, phoneTest, type Saved, type Take } from './phone.ts';

export { expect, onPhone };
export const pdf = (name: string) => join(FILES, `${name}.pdf`);
export const image = (name: string) => join(IMAGES, name);

/** PDFium writes this when its start takes more than ten seconds, on a busy computer. A start that never ends still fails the test, at its time limit. */
const SLOW_START = /^(still waiting on run dependencies:|dependency: wasm-instantiate|\(end of list\))$/;

/** The file name of a download. WebKit for Linux writes "_" for each space in it. The other browsers show the name that the app gave. */
export function nameOf(download: Download): string {
  const changed = process.platform === 'linux' && download.page().context().browser()?.browserType().name() === 'webkit';
  return changed ? download.suggestedFilename().replaceAll('_', ' ') : download.suggestedFilename();
}

/** A browser gives the file as a download. */
const takeDownload: Take = async (page, press) => {
  const waiting = page.waitForEvent('download');
  await press();
  const download = await waiting;
  return { name: nameOf(download), bytes: new Uint8Array(readFileSync(await download.path())) };
};

/** The part of the page that is on the screen. Playwright does not know it on a phone. */
export const viewOf = (page: Page) => page.evaluate(() => ({ width: innerWidth, height: innerHeight }));

/** The app as a user sees it, after its first visit, with the network off. */
export class App {
  readonly page: Page;
  private readonly take: Take;
  constructor(page: Page, take = takeDownload) {
    this.page = page;
    this.take = take;
  }
  async open(tool: string, ...files: string[]): Promise<void> {
    await this.page.goto(`./#/${tool}`);
    // A busy page sees two fast changes of the address as one. Then the first tool would never open.
    await this.page.evaluate(() => new Promise<void>((done) => { setTimeout(() => requestAnimationFrame(() => done())); }));
    if (files.length) await this.add(...files);
  }
  async add(...files: string[]): Promise<void> {
    await this.page.locator('input[type=file]').setInputFiles(files);
    await expect(this.page.getByText('Opening', { exact: true })).toHaveCount(0);
  }
  /** Saves the result, and opens it with another tool. */
  async passTo(tool: string): Promise<void> {
    const { name, bytes } = await this.file();
    await this.startAgain();
    await this.open(tool);
    await this.page.locator('input[type=file]').setInputFiles([{ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) }]);
    await expect(this.page.getByText('Opening', { exact: true })).toHaveCount(0);
  }
  /** Drops files on the page, as a user does from a folder window. */
  async drop(...files: string[]): Promise<void> {
    const parts = files.map((path) => ({ name: basename(path), data: readFileSync(path).toString('base64') }));
    const transfer = await this.page.evaluateHandle((items) => {
      const data = new DataTransfer();
      for (const { name, data: text } of items) data.items.add(new File([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))], name));
      return data;
    }, parts);
    await this.page.locator('main').dispatchEvent('dragover', { dataTransfer: transfer });
    await this.page.locator('main').dispatchEvent('drop', { dataTransfer: transfer });
  }
  /** The names of the tools on the home page, without the letters that some icons show. */
  tools() {
    return this.page.locator('.tool > span:last-child');
  }
  button(name: string | RegExp) {
    return this.page.getByRole('button', { name, exact: typeof name === 'string' });
  }
  /** Skips a test that makes pictures. Safari can do that, but the WebKit build for Windows cannot. */
  async needsPictures(): Promise<void> {
    base.skip(!(await this.page.evaluate(() => 'OffscreenCanvas' in window)), 'This browser build has no OffscreenCanvas');
  }
  /** Opens one of the test certificates in the tool that signs with them. */
  async chooseCertificate(name: string, password = KEY_PASSWORD): Promise<void> {
    await this.button(/^Choose (a certificate|another one)$/).click();
    const dialog = this.page.getByRole('dialog', { name: 'Your certificate' });
    await dialog.locator('input[type=file]').setInputFiles(join(CERTIFICATES, `${name}.p12`));
    await dialog.getByLabel('Password of the certificate').fill(password);
    await dialog.getByRole('button', { name: 'Use this certificate' }).click();
  }
  /** Leaves a result and closes all files. */
  async startAgain(): Promise<void> {
    await this.button('Start again with other files').click();
    await expect(this.button('Choose files')).toBeVisible();
  }
  /** Runs the tool and waits for the result page. */
  async run(name: string | RegExp): Promise<void> {
    await this.button(name).click();
    const ready = this.page.getByRole('heading', { name: /(is|are) ready$/ });
    const failed = this.page.getByRole('alert');
    await expect(ready.or(failed)).toBeVisible({ timeout: 30_000 });
    expect(await failed.allTextContents(), 'error message on the screen').toEqual([]);
  }
  /** The file that the app saves after somebody presses a button. */
  saved(press: () => Promise<void>): Promise<Saved> {
    return this.take(this.page, press);
  }
  file() {
    return this.saved(() => this.button('Download').click());
  }
  async zip(): Promise<{ name: string; files: Record<string, Uint8Array> }> {
    const { name, bytes } = await this.saved(() => this.button('Download all as ZIP').click());
    return { name, files: unzipSync(bytes) };
  }
}

/** Notes every request to another host and every error in the console. "check" fails the test when there is one. */
function watch(page: Page, home: string): { check: () => void } {
  const outside: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(home)) outside.push(request.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error' && !SLOW_START.test(message.text())) errors.push(message.text()); });
  return {
    check: () => {
      expect(outside, 'requests to other hosts').toEqual([]);
      expect(errors, 'errors in the browser console').toEqual([]);
    },
  };
}

const inBrowser = base.extend<{ app: App }>({
  app: async ({ page, context, baseURL, browserName }, use) => {
    const seen = watch(page, baseURL!);
    await page.goto('./');
    await expect(page.getByText('Works offline')).toBeVisible({ timeout: 20_000 });
    // In WebKit this switch also blocks the service worker. There, only offline.spec.ts tests the lost network.
    if (browserName !== 'webkit') await context.setOffline(true);
    await use(new App(page));
    seen.check();
  },
});

const inApp = phoneTest.extend<{ app: App }>({
  app: async ({ page, take }, use) => {
    const seen = watch(page, 'https://app.ownpdf.invalid/');
    await use(new App(page, take));
    seen.check();
  },
});

export const test = onPhone ? inApp as unknown as typeof inBrowser : inBrowser;
