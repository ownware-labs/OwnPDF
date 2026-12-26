import { _android, test as base, type AndroidDevice, type Page } from '@playwright/test';

/** `PHONE=1 npx playwright test` runs the same tests in the Android app, on the phone or virtual phone that adb shows. */
export const onPhone = process.env.PHONE === '1';

const HOME = 'https://app.ownpdf.invalid/';
const PACKAGE = 'com.ownware.ownpdf.test';
const FOLDER = '/sdcard/Download';

export interface Saved { name: string; bytes: Uint8Array }
/** Presses a button that saves a file, and gives the file. */
export type Take = (page: Page, press: () => Promise<void>) => Promise<Saved>;

/** A path as a word of the shell. Playwright cuts a command with letters outside ASCII, so each byte is a number. */
const quoted = (text: string) => `"$(printf '${[...Buffer.from(text)].map((byte) => `\\${byte.toString(8).padStart(3, '0')}`).join('')}')"`;

/** The files that are complete. Android hides the others. Without "| cat" it writes a "\" before each space. */
const list = async (device: AndroidDevice) => (await device.shell(`ls -1 ${FOLDER} | cat`)).toString('utf8').split('\n').map((name) => name.trim()).filter(Boolean);

/** Waits for the new file in the Downloads folder, reads it, and takes it away again, so the next one can have the same name. */
const takeFrom = (device: AndroidDevice): Take => async (_page, press) => {
  const before = new Set(await list(device));
  await press();
  for (const end = Date.now() + 15_000; Date.now() < end;) {
    const name = (await list(device)).find((entry) => !before.has(entry));
    if (name) {
      const path = quoted(`${FOLDER}/${name}`);
      const bytes = new Uint8Array(await device.shell(`cat ${path}`));
      await device.shell(`rm ${path}`);
      return { name, bytes };
    }
  }
  throw new Error('The app saved no file in the Downloads folder');
};

export const phoneTest = base.extend<{ take: Take }, { device: AndroidDevice; view: Page }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright reads the names of the fixtures from this pattern.
  device: [async ({}, use) => {
    const [device] = await _android.devices();
    if (!device) throw new Error('adb shows no phone');
    await use(device);
    await device.close();
  }, { scope: 'worker' }],
  view: [async ({ device }, use) => {
    await device.shell(`am force-stop ${PACKAGE}`);
    await device.shell(`pm grant ${PACKAGE} android.permission.CAMERA`);
    await device.shell(`am start -W -n ${PACKAGE}/com.ownware.ownpdf.MainActivity`);
    const page = await (await device.webView({ pkg: PACKAGE })).page();
    const goto = page.goto.bind(page);
    page.goto = (address, options) => goto(new URL(address, HOME).href, options);
    // It would also change the page of every later test.
    page.addInitScript = () => { base.skip(true, 'This test changes the browser itself'); return Promise.reject(new Error('skipped')); };
    await use(page);
  }, { scope: 'worker', timeout: 60_000 }],
  /** One page serves all tests, so each test starts with an empty one. */
  page: async ({ view }, use) => {
    await view.evaluate(async () => {
      localStorage.clear();
      for (const { name } of await indexedDB.databases()) if (name) indexedDB.deleteDatabase(name);
    });
    await view.goto('./#/');
    await view.reload();
    await use(view);
    for (const event of ['request', 'console', 'pageerror'] as const) view.removeAllListeners(event);
  },
  take: async ({ device }, use) => { await use(takeFrom(device)); },
});
