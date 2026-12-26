import { expectSound } from '../check.ts';
import { expect, image, test, type App } from './app.ts';

/** The colors of the first JPEG in a PDF. The places are shares of its width and height. */
async function colorsAt(app: App, bytes: Uint8Array, places: [number, number][]): Promise<number[][]> {
  return app.page.evaluate(async ({ data, places: spots }) => {
    const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
    const text = new TextDecoder('latin1').decode(bytes);
    const start = text.indexOf('\xff\xd8\xff');
    const bitmap = await createImageBitmap(new Blob([bytes.slice(start, text.indexOf('endstream', start))], { type: 'image/jpeg' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    return spots.map(([x, y]) => [...context.getImageData(Math.round(x * (bitmap.width - 1)), Math.round(y * (bitmap.height - 1)), 1, 1).data.slice(0, 3)]);
  }, { data: Buffer.from(bytes).toString('base64'), places });
}
const CORNERS: [number, number][] = [[0.01, 0.01], [0.99, 0.01], [0.99, 0.99], [0.01, 0.99]];

test.beforeEach(({ app }) => app.needsPictures());

test('a photo of a letter becomes a straight, white page with its colors', async ({ app }) => {
  await app.open('scan', image('paper-photo.jpg'));
  await app.run('Scan 1 page');
  const { name, bytes } = await app.file();
  expect(name).toBe('paper-photo scan.pdf');
  expect((await expectSound(bytes)).sizes).toEqual([[595, 842]]);
  const [a, b, c, d, stamp] = await colorsAt(app, bytes, [...CORNERS, [0.75, 0.84]]);
  for (const corner of [a, b, c, d]) for (const value of corner!) expect(value).toBeGreaterThan(245);
  expect(stamp![0]! - stamp![1]!, 'the red stamp stays red').toBeGreaterThan(90);
});

test('the words of the photo can be read after the scan', async ({ app }) => {
  await app.open('scan', image('paper-photo.jpg'));
  await app.page.getByLabel('Black and white').check();
  await app.run('Scan 1 page');
  const { bytes } = await app.file();
  expect(bytes.length, 'a black and white page is small').toBeLessThan(120_000);
  await app.button('Start again with other files').click();
  await app.open('ocr');
  await app.page.locator('input[type=file]').setInputFiles({ name: 'letter.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
  await expect(app.page.getByText('1 file, 1 page')).toBeVisible();
  await app.run('Read the text');
  const text = (await expectSound((await app.file()).bytes)).text[0]!.replaceAll(/\s+/g, ' ');
  for (const words of ['Rental agreement', 'starts on 1 January 2027', 'RM 1,450.00', 'electric cables', 'INV-20417']) expect(text).toContain(words);
});

test('a photo without a clear edge stays whole, and the user is told', async ({ app }) => {
  await app.open('scan', image('paper-photo.jpg'), image('photo.jpg'));
  await app.page.getByLabel('As in the photo').check();
  await app.run('Scan 2 pages');
  await expect(app.page.getByText('Some photos stay whole')).toBeVisible();
  await expect(app.page.getByText('Pages: 2')).toBeVisible();
  await app.button('Back to the pages').click();
  await app.page.getByLabel('Find the paper and make it straight').uncheck();
  await app.page.getByLabel('Page size').selectOption('fit');
  await app.run('Scan 2 pages');
  await expect(app.page.getByText('Some photos stay whole')).toHaveCount(0);
  const [corner] = await colorsAt(app, (await app.file()).bytes, CORNERS);
  expect(corner![0], 'the table is still there').toBeLessThan(120);
});

test('takes pages with the camera', async ({ app, browserName }) => {
  const cameras = await app.page.evaluate(async () => (await navigator.mediaDevices.enumerateDevices()).filter(({ kind }) => kind === 'videoinput').length);
  test.skip(browserName === 'webkit' && !cameras, 'This WebKit build has no camera');
  await app.open('scan');
  await app.button('Open the camera').click();
  await expect(app.button('Take photo')).toBeEnabled();
  await app.button('Take photo').click();
  await expect(app.page.getByText('1 photo taken')).toBeVisible();
  await app.button('Take photo').click();
  await expect(app.page.getByText('2 photos taken')).toBeVisible();
  await app.button('Done').click();
  await expect(app.page.getByText('2 files, 2 pages')).toBeVisible();
  await expect(app.page.getByText('Page 2.jpg')).toBeVisible();
  expect(await app.page.evaluate(() => document.querySelector('video')), 'the camera is off').toBeNull();
  await app.run('Scan 2 pages');
  expect((await expectSound((await app.file()).bytes)).sizes).toHaveLength(2);
});

test('no photo is lost when somebody leaves the camera at once', async ({ app, browserName }) => {
  const cameras = await app.page.evaluate(async () => (await navigator.mediaDevices.enumerateDevices()).filter(({ kind }) => kind === 'videoinput').length);
  test.skip(browserName === 'webkit' && !cameras, 'This WebKit build has no camera');
  await app.open('scan');
  // A slow phone needs seconds to write a photo. Here it needs as long as the test wants.
  await app.page.evaluate(() => {
    const copy = window.createImageBitmap.bind(window) as (source: ImageBitmapSource) => Promise<ImageBitmap>;
    const wait = new Promise<void>((done) => { Object.assign(window, { writeNow: done }); });
    window.createImageBitmap = async (source: ImageBitmapSource) => {
      await wait;
      return copy(source);
    };
  });
  await app.button('Open the camera').click();
  await app.button('Take photo').click();
  await app.button('Take photo').click();
  await app.button('Done').click();
  await expect(app.page.getByText('Adding the photos')).toBeVisible();
  await app.page.evaluate(() => { (window as unknown as { writeNow: () => void }).writeNow(); });
  await expect(app.page.getByRole('dialog')).toHaveCount(0);
  await expect(app.page.getByText('2 files, 2 pages')).toBeVisible({ timeout: 1000 });
});

test('says what to do when there is no camera', async ({ app }) => {
  await app.open('scan');
  // On the prototype, because WebKit can forget a change on "navigator.mediaDevices" itself when it cleans up its memory.
  await app.page.evaluate(() => { MediaDevices.prototype.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await app.button('Open the camera').click();
  await expect(app.page.getByText('The camera is not allowed')).toBeVisible();
  await app.button('Close').click();
  await expect(app.button('Choose files')).toBeVisible();
});
