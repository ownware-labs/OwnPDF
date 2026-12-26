import { readFileSync } from 'node:fs';
import { USER_PASSWORD } from '../fixtures/make.ts';
import { expect, pdf, test, type App } from './app.ts';

/** Stands in for android/app/src/main/kotlin/…/PageDoor.kt, so every browser can check the page's side of the Android app. */
const enter = async (app: App, room = 1e9) => {
  await app.page.addInitScript((most) => {
    const files = new Map<string, { name: string; use: string; bytes: string; done: boolean }>();
    const looks: boolean[] = [];
    const acts: string[] = [];
    const arrived: { id: string; name: string }[] = [];
    Object.assign(window, {
      phone: { files, looks, acts, arrived },
      OwnPDFShell: {
        begin: (name: string, use: string) => { files.set(String(files.size + 1), { name, use, bytes: '', done: false }); return String(files.size); },
        write: (id: string, piece: string) => { const file = files.get(id)!; file.bytes += atob(piece); return file.bytes.length <= most; },
        finish: (id: string) => { files.get(id)!.done = true; return files.get(id)!.name; },
        drop: (id: string) => { files.delete(id); },
        share: (ids: string) => { acts.push(`share ${ids}`); },
        print: (id: string) => { acts.push(`print ${id}`); },
        arrived: () => JSON.stringify(arrived.splice(0)),
        look: (dark: boolean) => { looks.push(dark); },
      },
    });
  }, room);
  // The page is open already. The stand-in starts with the next one.
  await app.page.reload();
};
interface Phone {
  phone: { files: Map<string, { name: string; use: string; bytes: string; done: boolean }>; looks: boolean[]; acts: string[]; arrived: { id: string; name: string }[] };
  ownpdfBack?: () => boolean; ownpdfArrived?: () => void;
}
const saved = (app: App) => app.page.evaluate(() => [...(window as unknown as Phone).phone.files.values()].map(({ name, use, bytes, done }) => ({ name, use, done, size: bytes.length, ends: bytes.slice(0, 5) + bytes.slice(-6).trim() })));
const acts = (app: App) => app.page.evaluate(() => (window as unknown as Phone).phone.acts);
const back = (app: App) => app.page.evaluate(() => (window as unknown as Phone).ownpdfBack!());

test('the Android app gets the file in pieces, and the page names it', async ({ app }) => {
  await enter(app);
  // Seven megabytes make ten pieces.
  await app.open('merge', pdf('chinese'), pdf('one'));
  await app.run('Merge 2 files');
  await app.button('Download').click();
  await expect(app.page.getByRole('status').filter({ hasText: 'Saved in the Downloads folder: chinese merged.pdf' })).toBeVisible();
  const files = await saved(app);
  expect(files).toEqual([{ name: 'chinese merged.pdf', use: 'save', done: true, size: expect.any(Number), ends: '%PDF-%%EOF' }]);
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

test('Share gives every result to the phone at once', async ({ app }) => {
  await enter(app);
  await app.open('split', pdf('small'));
  await app.page.getByLabel('Cut after every few pages').check();
  await app.page.getByLabel('Pages in each file').fill('2');
  await app.run('Split into 3 files');
  await app.button('Share').click();
  await expect.poll(() => acts(app)).toEqual(['share ["1","2","3"]']);
  expect((await saved(app)).map(({ name, use, done }) => `${use} ${name} ${done}`)).toEqual(['share small 1-2.pdf true', 'share small 3-4.pdf true', 'share small 5.pdf true']);
});

test('a browser has no Share button', async ({ app }) => {
  await app.open('merge', pdf('small'), pdf('one'));
  await app.run('Merge 2 files');
  await expect(app.button('Download')).toBeVisible();
  await expect(app.button('Share')).toHaveCount(0);
});

test('Print gives the PDF itself, and a protected one without its password', async ({ app }) => {
  await enter(app);
  await app.open('read', pdf('small'));
  await app.button('Print').click();
  await expect.poll(() => acts(app)).toEqual(['print 1']);
  const [plain] = await saved(app);
  expect(plain).toEqual({ name: 'small.pdf', use: 'print', done: true, size: readFileSync(pdf('small')).length, ends: '%PDF-%%EOF' });

  await app.page.locator('input[type=file]').setInputFiles(pdf('locked'));
  await app.page.getByLabel('Password').fill(USER_PASSWORD);
  await app.button('Open file').click();
  await expect(app.page.getByRole('heading', { name: 'locked.pdf' })).toBeVisible();
  await app.button('Print').click();
  await expect.poll(() => acts(app)).toEqual(['print 1', 'print 2']);
  expect(await app.page.evaluate(() => (window as unknown as Phone).phone.files.get('2')!.bytes.includes('/Encrypt'))).toBe(false);
});

test('a file from another app replaces the open work and waits on the home page', async ({ app }) => {
  await enter(app);
  await app.open('merge', pdf('small'), pdf('other'));
  await app.page.evaluate((data) => {
    const { phone, ownpdfArrived } = window as unknown as Phone;
    const ask = window.fetch;
    // In the app, AppServer.kt answers this address.
    const file = new Promise<Response>((done) => { Object.assign(window, { sendNow: () => done(new Response(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)))) }); });
    window.fetch = (input, init) => (input === './incoming/7' ? file : ask(input, init));
    phone.arrived.push({ id: '7', name: 'from mail.pdf' });
    ownpdfArrived!();
  }, readFileSync(pdf('one')).toString('base64'));
  const sign = app.page.getByText('Reading the file from the other app');
  await expect(sign).toBeVisible();
  await app.page.evaluate(() => { (window as unknown as { sendNow: () => void }).sendNow(); });
  await expect(app.page.getByRole('heading', { name: 'from mail.pdf' })).toBeVisible();
  await expect(app.page.getByText('1 page, A4')).toBeVisible();
  await expect(sign).toHaveCount(0);
});

test('files that cannot be read from the other app get their own message, and the open work stays', async ({ app }) => {
  await enter(app);
  await app.open('merge', pdf('small'), pdf('other'));
  await app.page.evaluate(() => {
    const { phone, ownpdfArrived } = window as unknown as Phone;
    const ask = window.fetch;
    const half = new ReadableStream({ start: (stream) => { stream.enqueue(new Uint8Array(100)); }, pull: (stream) => { stream.error(new Error('The other app stopped')); } });
    const answers: Record<string, Response> = { './incoming/8': new Response('Missing', { status: 404 }), './incoming/9': new Response(half) };
    window.fetch = (input, init) => (answers[String(input)] ? Promise.resolve(answers[String(input)]!) : ask(input, init));
    phone.arrived.push({ id: '8', name: 'from mail.pdf' }, { id: '9', name: 'half.pdf' });
    ownpdfArrived!();
  });
  await expect(app.page.getByText('OwnPDF cannot read from mail.pdf, half.pdf from the other app.')).toBeVisible();
  await expect(app.page.getByText('small.pdf').first()).toBeVisible();
});
