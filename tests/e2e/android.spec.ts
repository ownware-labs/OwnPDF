import { readFileSync } from 'node:fs';
import { expect, pdf, test, type App } from './app.ts';

/** Stands in for android/app/src/main/kotlin/…/PageDoor.kt, so every browser can check the page's side of the Android app. */
const enter = async (app: App, room = 1e9) => {
  await app.page.addInitScript((most) => {
    const files = new Map<string, { name: string; bytes: string; done: boolean }>();
    const looks: boolean[] = [];
    Object.assign(window, {
      phone: { files, looks },
      OwnPDFShell: {
        begin: (name: string) => { files.set(String(files.size + 1), { name, bytes: '', done: false }); return String(files.size); },
        write: (id: string, piece: string) => { const file = files.get(id)!; file.bytes += atob(piece); return file.bytes.length <= most; },
        finish: (id: string) => { files.get(id)!.done = true; return files.get(id)!.name; },
        drop: (id: string) => { files.delete(id); },
        look: (dark: boolean) => { looks.push(dark); },
      },
    });
  }, room);
  // The page is open already. The stand-in starts with the next one.
  await app.page.reload();
};
interface Phone { phone: { files: Map<string, { name: string; bytes: string; done: boolean }>; looks: boolean[] }; ownpdfBack?: () => boolean }
const saved = (app: App) => app.page.evaluate(() => [...(window as unknown as Phone).phone.files.values()].map(({ name, bytes, done }) => ({ name, done, size: bytes.length, ends: bytes.slice(0, 5) + bytes.slice(-6).trim() })));
const back = (app: App) => app.page.evaluate(() => (window as unknown as Phone).ownpdfBack!());

test('the Android app gets the file in pieces, and the page names it', async ({ app }) => {
  await enter(app);
  // Seven megabytes make ten pieces.
  await app.open('merge', pdf('chinese'), pdf('one'));
  await app.run('Merge 2 files');
  await app.button('Download').click();
  await expect(app.page.getByRole('status').filter({ hasText: 'Saved in the Downloads folder: chinese merged.pdf' })).toBeVisible();
  const files = await saved(app);
  expect(files).toEqual([{ name: 'chinese merged.pdf', done: true, size: expect.any(Number), ends: '%PDF-%%EOF' }]);
  expect(files[0]!.size).toBeGreaterThan(readFileSync(pdf('chinese')).length * 0.9);
});

test('a phone without space says so, and keeps no half file', async ({ app }) => {
  await enter(app, 100);
  await app.open('merge', pdf('small'), pdf('one'));
  await app.run('Merge 2 files');
  await app.button('Download').click();
  await expect(app.page.getByText('The file could not be saved.')).toBeVisible();
  expect(await saved(app)).toEqual([]);
});

test('Back on a phone closes the nearest thing, and leaves the app only from the home page', async ({ app }) => {
  await enter(app);
  await app.open('merge', pdf('small'), pdf('one'));
  await app.run('Merge 2 files');
  expect(await back(app)).toBe(true);
  await expect(app.button('Merge 2 files')).toBeVisible();
  expect(await back(app)).toBe(true);
  await expect(app.page.getByRole('heading', { name: '2 files' })).toBeVisible();
  expect(await back(app)).toBe(false);
  await app.open('sign-certificate', pdf('small'));
  await app.button('Choose a certificate').click();
  await expect(app.page.locator('dialog[open]')).toBeVisible();
  expect(await back(app)).toBe(true);
  await expect(app.page.locator('dialog[open]')).toHaveCount(0);
  await expect(app.button('Choose a certificate')).toBeVisible();
});

test('the bars of the phone follow the colors of the page', async ({ app }) => {
  await enter(app);
  await app.open('merge');
  await app.button('Use dark colors').click();
  await expect.poll(() => app.page.evaluate(() => (window as unknown as Phone).phone.looks.at(-1))).toBe(true);
});
