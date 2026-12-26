import { readFileSync } from 'node:fs';
import { expectSound, tags } from '../check.ts';
import { KEY_PASSWORD } from '../fixtures/certificates.ts';
import { OWNER_PASSWORD, USER_PASSWORD } from '../fixtures/make.ts';
import { qpdf } from '../qpdf.ts';
import { certificateIn, signaturesOf } from '../signatures.ts';
import { expect, pdf, test, type App } from './app.ts';

const RUN = 'Sign the file';
const HERE = 'Place it on this page';

async function chosen(app: App, name: string, holder: string): Promise<void> {
  await app.chooseCertificate(name);
  await expect(app.page.getByRole('group', { name: 'Certificate' }).getByText(holder, { exact: true })).toBeVisible();
}
/** The old file is still the start of the new one, byte by byte. */
const isAdded = (bytes: Uint8Array, old: Uint8Array) => expect(Buffer.from(bytes.subarray(0, old.length)).equals(Buffer.from(old))).toBe(true);

test('a certificate signs a file, and another program confirms it', async ({ app }) => {
  await app.open('sign-certificate', pdf('small'));
  await expect(app.button(RUN)).toBeDisabled();
  await chosen(app, 'rsa', 'Aminah Yusof');
  await expect(app.page.getByText('From Test Office')).toBeVisible();
  await expect(app.button(RUN)).toBeDisabled();
  // Most people sign on the last page.
  await expect(app.page.getByLabel('Page', { exact: true })).toHaveValue('5');
  await app.button(HERE).click();
  await app.page.getByLabel('Reason (optional)').fill('I agree /Contents <');
  await app.page.getByLabel('Place (optional)').fill('Ipoh (Perak) 怡保');
  await app.run(RUN);
  const { name, bytes } = await app.file();
  expect(name).toBe('small signed.pdf');
  isAdded(bytes, readFileSync(pdf('small')));
  expect(tags(await expectSound(bytes))).toEqual(['SMALL-1', 'SMALL-2', 'SMALL-3', 'SMALL-4', 'SMALL-5']);
  const [signature, ...others] = await signaturesOf(bytes);
  expect(others).toEqual([]);
  expect(signature).toMatchObject({ field: 'Signature1', name: 'Aminah Yusof', reason: 'I agree /Contents <', location: 'Ipoh (Perak) 怡保', form: '/ETSI.CAdES.detached', whole: true, page: 5 });
  expect(signature!.date).toMatch(/^D:20\d{12}([+-]\d\d'\d\d|Z)$/);
});

test('OpenSSL refuses a file that somebody changed after the signature', async ({ app }) => {
  await app.open('sign-certificate', pdf('one'));
  await chosen(app, 'ec', '陈小明');
  await app.page.getByLabel('Show the signature on a page').uncheck();
  await app.run(RUN);
  const { bytes } = await app.file();
  const [signature] = await signaturesOf(bytes);
  expect(signature).toMatchObject({ name: '陈小明', whole: true, page: 1, rect: [0, 0, 0, 0], look: null });
  // The place in the middle of a font is of no use to a person, but it belongs to what was signed.
  const changed = bytes.slice();
  const at = Buffer.from(bytes).indexOf('/ModDate') + 14;
  changed[at] = changed[at]! ^ 1;
  await expect(signaturesOf(changed)).rejects.toThrow(/digest|verif/i);
});

for (const file of ['to-sign', 'to-sign-table']) {
  test(`${file}: two people sign in the fields of the file, and both signatures stay valid`, async ({ app }) => {
    await app.open('sign-certificate', pdf(file));
    const place = app.page.getByLabel('Where to sign');
    await expect(place.locator('option')).toHaveText(['A new place', 'Field “Buyer”', 'Field “Seller”', 'Field “Unseen”']);
    await expect(place.locator('option:checked')).toHaveText('Field “Buyer”');
    await chosen(app, 'rsa', 'Aminah Yusof');
    await expect(app.page.locator('.seal-frame')).toBeInViewport({ ratio: 1 });
    await app.run(RUN);
    const first = (await app.file()).bytes;
    expect(await signaturesOf(first)).toMatchObject([{ field: 'Buyer', whole: true, page: 1, rect: [320, 60, 540, 130] }]);

    await app.passTo('sign-certificate');
    await expect(app.page.getByText('This file already has a signature. It stays valid.')).toBeVisible();
    await expect(place.locator('option')).toHaveText(['A new place', 'Field “Seller”', 'Field “Unseen”']);
    await chosen(app, 'legacy', 'Aminah Yusof');
    // The page is stored sideways, and the frame on the screen is still wide.
    const frame = (await app.page.locator('.seal-frame').boundingBox())!;
    expect(frame.width / frame.height).toBeCloseTo(220 / 70, 1);
    await app.run(RUN);
    const second = (await app.file()).bytes;
    isAdded(second, first);
    await expectSound(second);
    expect(await signaturesOf(second)).toMatchObject([{ field: 'Buyer', whole: false }, { field: 'Seller', whole: true, page: 2 }].sort((a, b) => a.page! - b.page!));

    await app.passTo('sign-certificate');
    await expect(app.page.getByText('This file already has 2 signatures. They stay valid.')).toBeVisible();
    await place.selectOption({ label: 'A new place' });
    await chosen(app, 'p521', 'Mei Ling');
    await app.button(HERE).click();
    await app.run(RUN);
    const third = (await app.file()).bytes;
    expect((await signaturesOf(third)).map(({ field, whole }) => [field, whole]).sort()).toEqual([['Buyer', false], ['Seller', false], ['Signature1', true]]);
  });
}

test('a box can be drawn, moved and changed in size', async ({ app }) => {
  await app.open('sign-certificate', pdf('one'));
  await chosen(app, 'p384', 'Ravi Kumar');
  const { page } = app;
  // On a small screen, the settings have moved the page away.
  await page.evaluate(() => scrollTo(0, 0));
  const sheet = (await page.locator('.page-sheet').boundingBox())!;
  const scale = sheet.width / 595.28;
  const at = (x: number, y: number) => [sheet.x + x * scale, sheet.y + y * scale] as const;
  await page.mouse.move(...at(100, 200));
  await page.mouse.down();
  await page.mouse.move(...at(200, 240));
  await page.mouse.move(...at(300, 260));
  await page.mouse.up();
  const frame = page.getByRole('group', { name: 'Box for the signature' });
  await frame.focus();
  for (const key of ['Shift+ArrowRight', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(key);
  await page.getByRole('button', { name: 'Bottom right corner' }).focus();
  await page.keyboard.press('Shift+ArrowDown');
  await app.run(RUN);
  const { bytes } = await app.file();
  const [signature] = await signaturesOf(bytes);
  const [x, bottom, right, top] = signature!.rect as [number, number, number, number];
  const wanted = [110, 841.89 - 272, 310, 841.89 - 202];
  for (const [i, value] of [x, bottom, right, top].entries()) expect(Math.abs(value - wanted[i]!), `side ${i}`).toBeLessThan(1.5);
});

test('handwriting and words stand upright in the box, also on a page that is stored sideways', async ({ app }) => {
  await app.open('sign-certificate', pdf('to-sign'));
  await app.page.getByLabel('Where to sign').selectOption({ label: 'Field “Seller”' });
  await chosen(app, 'rsa', 'Aminah Yusof');
  await app.button('Add handwriting').click();
  const dialog = app.page.getByRole('dialog', { name: 'Your signature' });
  await dialog.getByLabel('Type').check();
  await dialog.getByLabel('Your name').fill('Aminah');
  await dialog.getByRole('button', { name: 'Put on the page' }).click();
  await app.run(RUN);
  const { bytes } = await app.file();
  await signaturesOf(bytes);
  // Without its form, the page shows the picture of the signature like any other content.
  await app.startAgain();
  await app.open('flatten');
  await app.page.locator('input[type=file]').setInputFiles([{ name: 'signed.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) }]);
  await app.run('Flatten');
  const flat = await expectSound((await app.file()).bytes);
  expect(flat.text[1]!.replace(/\s+/g, ' ')).toContain('Digitally signed by Aminah Yusof');
});

test('a person makes a certificate, signs with it, and opens it again later', async ({ app }) => {
  await app.open('sign-certificate', pdf('chinese'));
  await app.button('Choose a certificate').click();
  const dialog = app.page.getByRole('dialog', { name: 'Your certificate' });
  await dialog.getByLabel('Make my own').check();
  await dialog.getByRole('textbox', { name: 'Your name' }).fill('李 Aminah');
  await dialog.getByLabel('New password').fill('rahsia 秘密');
  await dialog.getByLabel('Repeat the password').fill('rahsia');
  await dialog.getByRole('button', { name: 'Make and save' }).click();
  await expect(dialog.getByRole('alert')).toContainText('The two passwords are different');
  await dialog.getByLabel('Repeat the password').fill('rahsia 秘密');
  const { name, bytes: made } = await app.saved(() => dialog.getByRole('button', { name: 'Make and save' }).click());
  expect(name).toBe('李 Aminah.p12');
  const own = Buffer.from(made);
  await expect(app.page.getByText('Made by its owner.')).toBeVisible();
  await app.button(HERE).click();
  await app.run(RUN);
  const { bytes } = await app.file();
  // Nobody vouches for it, so a reader does not trust it before a person says so.
  await expect(signaturesOf(bytes)).rejects.toThrow(/self.signed|certificate verify/i);
  expect(await signaturesOf(bytes, certificateIn(own, 'rahsia 秘密'))).toMatchObject([{ name: '李 Aminah', whole: true }]);

  // The app remembers it until the tool closes.
  await app.startAgain();
  await app.add(pdf('one'));
  await expect(app.page.getByRole('group', { name: 'Certificate' }).getByText('李 Aminah')).toBeVisible();
  await app.open('sign');
  await app.open('sign-certificate');
  await app.add(pdf('one'));
  await app.button('Choose a certificate').click();
  await dialog.locator('input[type=file]').setInputFiles([{ name: 'own.p12', mimeType: 'application/x-pkcs12', buffer: own }]);
  await dialog.getByLabel('Password of the certificate').fill('rahsia 秘密');
  await dialog.getByRole('button', { name: 'Use this certificate' }).click();
  await expect(app.page.getByRole('group', { name: 'Certificate' }).getByText('李 Aminah')).toBeVisible();
});

test('the next file has the certificate at once', async ({ app }) => {
  const { page } = app;
  await app.open('sign-certificate', pdf('one'));
  await chosen(app, 'rsa', 'Aminah Yusof');
  // A button that changes its name also moves, and then a click goes to the wrong place.
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      for (const { textContent } of document.querySelectorAll('button')) if (/^Choose (a certificate|another one)$/.test(textContent) && seen.at(-1) !== textContent) seen.push(textContent);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await page.locator('input[type=file]').first().setInputFiles(pdf('long'));
  await expect(page.getByText('1 file, 240 pages')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Certificate' }).getByText('Aminah Yusof', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['Choose another one']);
});

test('a certificate file that cannot sign gets a clear message', async ({ app }) => {
  await app.open('sign-certificate', pdf('one'));
  const alert = app.page.getByRole('dialog').getByRole('alert');
  for (const [name, password, message] of [
    ['rsa', 'Let me sign', 'That password does not open the certificate'], ['broken', '', 'This is not a certificate file'], ['no-key', KEY_PASSWORD, 'This certificate file cannot sign'],
    ['web', KEY_PASSWORD, 'This certificate is not made for signatures'], ['ed', KEY_PASSWORD, 'OwnPDF cannot use this kind of key'],
  ] as const) {
    await app.chooseCertificate(name, password);
    await expect(alert, name).toContainText(message);
    await app.page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  }
  await app.chooseCertificate('expired');
  await app.button(HERE).click();
  await expect(app.page.getByText('This certificate is not valid today')).toBeVisible();
  await expect(app.button(RUN)).toBeDisabled();
});

test('a protected file is signed as a new file, but not when that breaks a signature', async ({ app }) => {
  await app.open('sign-certificate', pdf('locked'));
  await app.page.getByLabel('Password', { exact: true }).fill(USER_PASSWORD);
  await app.button('Open file').click();
  await chosen(app, 'ec', '陈小明');
  await app.button(HERE).click();
  await app.run(RUN);
  await expect(app.page.getByText('The new file has no password')).toBeVisible();
  const { bytes } = await app.file();
  expect(await signaturesOf(bytes)).toMatchObject([{ name: '陈小明', whole: true }]);

  const { out } = await qpdf({ 'in.pdf': bytes }, ['in.pdf', '--encrypt', '--user-password=', `--owner-password=${OWNER_PASSWORD}`, '--bits=256', '--modify=none', '--', 'out.pdf']);
  await app.startAgain();
  await app.page.locator('input[type=file]').setInputFiles([{ name: 'signed.pdf', mimeType: 'application/pdf', buffer: Buffer.from(out!) }]);
  await app.page.getByLabel(/password/i).fill(OWNER_PASSWORD);
  await app.button('Open file').click();
  await expect(app.page.getByText('This file cannot be signed again')).toBeVisible();
  await expect(app.button(RUN)).toBeDisabled();
});

test('a signature that allows no change stops the next one', async ({ app }) => {
  await app.open('sign-certificate', pdf('final'));
  await expect(app.page.getByText('This file cannot be signed again')).toBeVisible();
  await expect(app.button(RUN)).toBeDisabled();
  await expect(app.button(HERE)).toHaveCount(0);
});
