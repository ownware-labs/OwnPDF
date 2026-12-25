import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { PDFDict, PDFDocument, PDFName, PDFString, StandardFonts, cmyk, degrees, rgb, type PDFPage } from '@cantoo/pdf-lib';
import fontkit from '@cantoo/fontkit';
import { qpdf } from '../qpdf.ts';
import { makeCertificates } from './certificates.ts';
import { secrets } from './secrets.ts';

/** Writes the sample PDFs. They are made on each machine, so no large file is in the repository. */

const here = dirname(fileURLToPath(import.meta.url));
export const FILES = join(here, 'files');
export const IMAGES = join(here, 'images');
export const CERTIFICATES = join(FILES, 'certificates');
export const USER_PASSWORD = 'open me';
export const OWNER_PASSWORD = 'boss 1';
const FONT = 'node_modules/@embedpdf/fonts-sc/fonts/NotoSansHans-Regular.otf';

async function text(tag: string, count: number, sizes: [number, number][] = [[595.28, 841.89]]): Promise<PDFDocument> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.setTitle(`${tag} title`);
  for (let i = 1; i <= count; i += 1) {
    const page = pdf.addPage(sizes[(i - 1) % sizes.length]);
    page.drawText(`${tag}-${i}`, { x: 40, y: page.getHeight() - 90, size: 36, font });
    for (let line = 0; line < 12; line += 1) page.drawText(`Line ${line + 1} of page ${i} with some ordinary words`, { x: 40, y: page.getHeight() - 140 - line * 22, size: 12, font });
  }
  return pdf;
}

async function scanned(): Promise<PDFDocument> {
  const pdf = await PDFDocument.create();
  const photo = await pdf.embedJpg(readFileSync(join(IMAGES, 'photo.jpg')));
  const clear = await pdf.embedPng(readFileSync(join(IMAGES, 'clear.png')));
  pdf.addPage([595, 842]).drawImage(photo, { x: 0, y: 0, width: 595, height: 842 });
  pdf.addPage([595, 842]).drawImage(photo, { x: 50, y: 50, width: 400, height: 200 });
  pdf.addPage([842, 595]).drawImage(clear, { x: 0, y: 0, width: 300, height: 400 });
  return pdf;
}

async function chinese(): Promise<PDFDocument> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);
  const font = await pdf.embedFont(readFileSync(FONT), { subset: false });
  for (const line of ['合同第一页', '付款条件第二页']) pdf.addPage([595, 842]).drawText(line, { x: 60, y: 700, size: 40, font });
  return pdf;
}

/** The clauses of a small contract. Each one is a list of words that flows over lines and pages. */
const CLAUSES = [
  'This agreement is made on 4 March 2026 between Meranti Trading and the customer named on the first page. It replaces all earlier agreements between them.',
  'The customer pays a deposit of RM 1,200 before the work starts. The rest is due within thirty days after the last delivery, by bank transfer to the account on the invoice.',
  'Meranti Trading delivers the goods to the address of the customer on working days between nine in the morning and five in the afternoon.',
  'The customer checks the goods when they arrive and reports missing or broken parts within seven days. Later reports are accepted only for hidden faults.',
  'All prices include packing and transport inside Peninsular Malaysia. Transport to Sabah and Sarawak costs extra and is agreed in writing before each order.',
  'The goods stay the property of Meranti Trading until the customer has paid the full price. The customer keeps them safe and insured during this time.',
  'Each side can end this agreement with a notice of sixty days. Orders that were accepted before the notice are still carried out.',
  'Neither side is responsible for a delay that comes from floods, strikes, or orders of the government, as long as it tells the other side without delay.',
  'Both sides keep the prices and the names of their customers secret for two years after the end of this agreement.',
  'The law of Malaysia applies to this agreement. The courts of Ipoh decide when the two sides cannot find a solution together.',
];

/** An old and a new version of one contract, as an office program writes them: a title and a page number on each page, flowing text, a table and a stamp. */
async function contract(isNew: boolean): Promise<PDFDocument> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);
  const [font, bold] = [await pdf.embedFont(StandardFonts.Helvetica), await pdf.embedFont(StandardFonts.HelveticaBold)];
  const han = await pdf.embedFont(readFileSync(FONT), { subset: false });
  let clauses = CLAUSES;
  if (isNew) {
    clauses = CLAUSES.map((text) => text.replace('RM 1,200', 'RM 1,500').replace('thirty days after', 'fourteen days after').replace('sixty days', 'ninety days'));
    clauses.splice(8, 1);
    clauses.splice(3, 0, 'The customer names one person who receives the goods. This person signs the delivery note with the full name, the date and the time.');
  }
  let page = pdf.addPage([595.28, 841.89]);
  let y = 720;
  page.drawText('Supply agreement', { x: 60, y: 750, size: 24, font: bold });
  for (const [i, clause] of clauses.entries()) {
    const words = `${i + 1}. ${clause}`.split(' ');
    let line = '';
    const write = () => {
      if (y < 110) [page, y] = [pdf.addPage([595.28, 841.89]), 750];
      page.drawText(line, { x: 60, y, size: 14, font });
      y -= 27;
      line = '';
    };
    for (const word of words) {
      if (font.widthOfTextAtSize(`${line} ${word}`, 14) > 475) write();
      line = line ? `${line} ${word}` : word;
    }
    write();
    y -= 18;
  }
  page.drawText(isNew ? '买方应在十四天内付款。' : '买方应在三十天内付款。', { x: 60, y: y - 4, size: 14, font: han });
  if (isNew) {
    const extra = pdf.insertPage(1, [595.28, 841.89]);
    extra.drawText('Annex A: price list', { x: 60, y: 740, size: 18, font: bold });
    for (const [i, [name, price]] of [['Steel shelf', 'RM 240'], ['Wooden desk', 'RM 655'], ['Office chair', 'RM 310']].entries()) {
      extra.drawText(name!, { x: 70, y: 690 - i * 24, size: 12, font });
      extra.drawText(price!, { x: 300, y: 690 - i * 24, size: 12, font });
    }
  }
  for (const [i, each] of pdf.getPages().entries()) {
    each.drawText('Meranti Trading, supply agreement', { x: 60, y: 805, size: 9, font });
    each.drawText(`Page ${i + 1} of ${pdf.getPageCount()}`, { x: 480, y: 40, size: 9, font });
  }
  // The stamp has no words. Only its color is different.
  pdf.getPage(0).drawCircle({ x: 500, y: 765, size: 22, color: isNew ? rgb(0.1, 0.45, 0.8) : rgb(0.8, 0.15, 0.1) });
  return pdf;
}

/** Chinese text that names a font, but does not contain it. Many office programs write such files. */
function withoutFont(): string {
  const text = [...'合同第一页'].map((letter) => letter.charCodeAt(0).toString(16).padStart(4, '0')).join('');
  const stream = `BT /F1 40 Tf 60 700 Td <${text}> Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type0 /BaseFont /SimSun /Encoding /UniGB-UCS2-H /DescendantFonts [6 0 R] >>',
    '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /SimSun /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 2 >> /FontDescriptor 7 0 R /DW 1000 >>',
    '<< /Type /FontDescriptor /FontName /SimSun /Flags 6 /FontBBox [0 -141 1000 859] /ItalicAngle 0 /Ascent 859 /Descent -141 /CapHeight 700 /StemV 80 >>',
  ];
  return assembled(objects);
}

function assembled(objects: string[]): string {
  let file = '%PDF-1.7\n';
  const table = objects.map((body, i) => {
    const at = String(file.length).padStart(10, '0');
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return `${at} 00000 n \n`;
  });
  return `${file}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${file.length}\n%%EOF\n`;
}

/** Mixed sizes, a page that is stored sideways, and a page with a smaller visible area. */
async function mixed(): Promise<PDFDocument> {
  const pdf = await text('MIXED', 4, [[595.28, 841.89], [841.89, 1190.55], [226.77, 467.72], [612, 792]]);
  pdf.getPage(1).setRotation(degrees(90));
  pdf.getPage(3).setCropBox(100, 100, 300, 500);
  return pdf;
}

async function form(): Promise<PDFDocument> {
  const pdf = await text('FORM', 2);
  const field = pdf.getForm().createTextField('name');
  field.setText('Filled value');
  field.addToPage(pdf.getPage(0), { x: 60, y: 300, width: 250, height: 30, borderColor: rgb(0, 0, 0) });
  const link = pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [60, 200, 200, 230], Border: [0, 0, 1], A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.com/') } });
  pdf.getPage(1).node.set(PDFName.of('Annots'), pdf.context.obj([pdf.context.register(link)]));
  return pdf;
}

/** Every kind of question that a form can ask. The second page is stored sideways. */
async function questions(): Promise<PDFDocument> {
  const pdf = await text('ASK', 2);
  pdf.getPage(1).setRotation(degrees(90));
  const [first, second] = pdf.getPages() as [ReturnType<typeof pdf.getPage>, ReturnType<typeof pdf.getPage>];
  const form = pdf.getForm();
  form.createTextField('person.name').addToPage(first, { x: 60, y: 400, width: 250, height: 24 });
  const notes = form.createTextField('notes');
  notes.enableMultiline();
  notes.addToPage(first, { x: 60, y: 300, width: 250, height: 80 });
  const agree = form.createCheckBox('agree');
  agree.enableRequired();
  agree.addToPage(first, { x: 60, y: 260, width: 18, height: 18 });
  const size = form.createRadioGroup('size');
  size.addOptionToPage('small', first, { x: 60, y: 220, width: 18, height: 18 });
  size.addOptionToPage('large', first, { x: 120, y: 220, width: 18, height: 18 });
  const country = form.createDropdown('country');
  country.setOptions(['Malaysia', 'Singapore', '日本']);
  country.addToPage(first, { x: 60, y: 170, width: 160, height: 24 });
  const days = form.createOptionList('days');
  days.setOptions(['Mon', 'Tue', 'Wed']);
  days.enableMultiselect();
  days.addToPage(first, { x: 60, y: 90, width: 100, height: 60 });
  const fixed = form.createTextField('fixed');
  fixed.setText('Do not change');
  fixed.enableReadOnly();
  fixed.addToPage(first, { x: 300, y: 170, width: 160, height: 24 });
  const short = form.createTextField('code');
  short.setMaxLength(4);
  short.addToPage(second, { x: 60, y: 300, width: 100, height: 24 });
  return pdf;
}

/** Pages whose boxes, unit or rotation are unusual. All four corners of the visible part of each page have a coloured square: red, green, blue, dark. */
async function boxes(): Promise<PDFDocument> {
  const pdf = await PDFDocument.create();
  const page = (corners: [number, number, number, number], turn: number, entries: Record<string, number[] | number>) => {
    const next = pdf.addPage([600, 800]);
    const [left, bottom, right, top] = corners;
    const places: [number, number][] = [[left, top - 40], [right - 40, top - 40], [right - 40, bottom], [left, bottom]];
    const colors = [rgb(1, 0, 0), rgb(0, 0.8, 0), rgb(0.1, 0.1, 0.1), rgb(0, 0, 1)];
    // The square at the upper left corner of the page as it is seen is always red.
    for (let i = 0; i < 4; i += 1) next.drawRectangle({ x: places[i]![0], y: places[i]![1], width: 40, height: 40, color: colors[(i + turn / 90) % 4]! });
    next.setRotation(degrees(turn));
    for (const [name, value] of Object.entries(entries)) next.node.set(PDFName.of(name), pdf.context.obj(value as number[]));
  };
  page([0, 0, 600, 800], 0, { TrimBox: [50, 60, 500, 700], BleedBox: [20, 20, 580, 780] });
  page([80, 150, 500, 650], 90, { CropBox: [80, 150, 500, 650], TrimBox: [150, 200, 450, 600] });
  page([0, 0, 600, 800], 180, { UserUnit: 2 });
  page([50, 0, 600, 800], 270, { CropBox: [50, -100, 900, 1000] });
  page([0, 60, 420, 700], 0, { CropBox: [0, 60, 420, 700] });
  return pdf;
}

/** One size and one rotation for all pages, written only once in the page tree. */
function shared(): string {
  const pages = [1, 2, 3].map((number) => `BT /F1 36 Tf 40 500 Td (SHARED-${number}) Tj ET`);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [4 0 R 5 0 R 6 0 R] /Count 3 /MediaBox [0 0 400 600] /Rotate 90 /Resources << /Font << /F1 3 0 R >> >> >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...pages.map((_, i) => `<< /Type /Page /Parent 2 0 R /Contents ${7 + i} 0 R >>`), ...pages.map((stream) => `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`),
  ];
  return assembled(objects);
}

/** A picture with many colours and fine grain, like a photo, that no compression without loss can make small. */
function photo(width: number, height: number): Buffer {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  let seed = 7;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const [grain, at] = [(seed >> 16) % 24, y * (width * 3 + 1) + 1 + x * 3];
      rows[at] = 120 + Math.round(90 * Math.sin(x / 90)) + grain;
      rows[at + 1] = 110 + Math.round(90 * Math.cos(y / 110)) + grain;
      rows[at + 2] = 100 + Math.round(80 * Math.sin((x + y) / 130)) + grain;
    }
  }
  const part = (name: string, body: Buffer): Buffer => {
    const head = Buffer.concat([Buffer.from(name, 'latin1'), body]);
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(body.length);
    sum.writeUInt32BE(crc32(head));
    return Buffer.concat([length, head, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', header), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))]);
}

/** One page for each way to store the colours of a picture. Each corner of a picture has its own colour, with grain, so that a JPEG is much smaller. */
function colours(): Buffer {
  const SIDE = 600;
  const corners = [[230, 30, 30], [30, 200, 30], [30, 30, 220], [240, 240, 240]];
  const make = (channels: number, write: (rgb: number[], grain: number) => number[]): Buffer => {
    const out = Buffer.alloc(SIDE * SIDE * channels);
    let seed = 3;
    for (let i = 0; i < SIDE * SIDE; i += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const corner = corners[(i % SIDE < SIDE / 2 ? 0 : 1) + (i < (SIDE * SIDE) / 2 ? 0 : 2)]!;
      out.set(write(corner, (seed >> 16) % 14), i * channels);
    }
    return out;
  };
  const plain = make(3, (rgb, grain) => rgb.map((value) => value + grain));
  const palette = Buffer.from(Array.from({ length: 256 }, (_, i) => corners[i >> 6]!.map((value) => value + ((i & 63) >> 2) % 14)).flat()).toString('hex');
  const kinds: [string, Buffer][] = [
    ['/ColorSpace /DeviceRGB /BitsPerComponent 8', plain],
    ['/ColorSpace /DeviceRGB /BitsPerComponent 8 /Decode [1 0 1 0 1 0]', make(3, (rgb, grain) => rgb.map((value) => 255 - value - grain))],
    [`/ColorSpace [/Indexed /DeviceRGB 255 <${palette}>] /BitsPerComponent 8`, make(1, (rgb, grain) => [corners.findIndex((corner) => corner[0] === rgb[0] && corner[1] === rgb[1]) * 64 + grain * 4])],
    ['/ColorSpace /DeviceGray /BitsPerComponent 8', make(1, (rgb, grain) => [Math.min(255, Math.round((rgb[0]! + rgb[1]! + rgb[2]!) / 3) + grain)])],
    ['/ColorSpace /DeviceCMYK /BitsPerComponent 8', make(4, (rgb, grain) => [...rgb.map((value) => 255 - value - grain), 0])],
    ['/ColorSpace /DeviceRGB /BitsPerComponent 16', make(6, (rgb, grain) => rgb.flatMap((value) => [value + grain, grain]))],
    ['/ColorSpace [/CalRGB << /WhitePoint [0.9505 1 1.089] /Gamma [2.2 2.2 2.2] >>] /BitsPerComponent 8', plain],
    ['/ColorSpace [/Lab << /WhitePoint [0.9642 1 0.8249] /Range [-128 127 -128 127] >>] /BitsPerComponent 8', make(3, (rgb, grain) => [Math.min(250, Math.round((rgb[0]! + rgb[1]!) / 2) + grain), 128 + (rgb[0]! > 200 && rgb[1]! < 99 ? 60 : 0), 128 - (rgb[2]! > 200 && rgb[0]! < 99 ? 60 : 0)])],
    ['/ColorSpace /DeviceRGB /BitsPerComponent 8 /Mask [230 243 30 43 30 43]', plain],
  ];
  const count = kinds.length;
  const parts: (string | Buffer)[][] = [
    ['<< /Type /Catalog /Pages 2 0 R >>'], [`<< /Type /Pages /Count ${count} /Kids [${kinds.map((_, i) => `${3 + i} 0 R`).join(' ')}] /MediaBox [0 0 300 300] >>`],
    ...kinds.map((_, i) => [`<< /Type /Page /Parent 2 0 R /Contents ${3 + count + i} 0 R /Resources << /XObject << /P ${3 + 2 * count + i} 0 R >> >> >>`]),
    ...kinds.map(() => ['<< /Length 32 >>\nstream\nq 144 0 0 144 78 78 cm /P Do Q   \nendstream']),
    ...kinds.map(([dict, pixels]) => { const body = deflateSync(pixels); return [`<< /Type /XObject /Subtype /Image /Width ${SIDE} /Height ${SIDE} ${dict} /Filter /FlateDecode /Length ${body.length} >>\nstream\n`, body, '\nendstream']; }),
  ];
  const chunks: Buffer[] = [Buffer.from('%PDF-1.7\n')];
  let at = chunks[0]!.length;
  const table = parts.map((body, i) => {
    const chunk = Buffer.concat([`${i + 1} 0 obj\n`, ...body, '\nendobj\n'].map((part) => (typeof part === 'string' ? Buffer.from(part, 'latin1') : part)));
    const row = `${String(at).padStart(10, '0')} 00000 n \n`;
    chunks.push(chunk);
    at += chunk.length;
    return row;
  });
  return Buffer.concat([...chunks, Buffer.from(`xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${table.join('')}trailer\n<< /Size ${parts.length + 1} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`)]);
}

/** Comments that leave their look to the reader. Many programs write such files. */
async function comments(): Promise<PDFDocument> {
  const pdf = await text('NOTE', 1);
  const page = pdf.getPage(0);
  const list = [
    { Subtype: 'Highlight', Rect: [40, 300, 200, 330], QuadPoints: [40, 330, 200, 330, 40, 300, 200, 300], C: [1, 0, 0], F: 4 },
    { Subtype: 'Square', Rect: [300, 300, 400, 400], C: [0, 0, 1], IC: [0, 0, 1], F: 4 },
    { Subtype: 'Text', Rect: [500, 700, 520, 720], Contents: PDFString.of('Look here'), F: 4 },
  ];
  page.node.set(PDFName.of('Annots'), pdf.context.obj(list.map((entry) => pdf.context.register(pdf.context.obj({ Type: 'Annot', ...entry })))));
  return pdf;
}

/** Uses much that an archive file must not hold: scripts, an attached file, a font that is not inside, print colors and layers without a name. */
async function risky(): Promise<PDFDocument> {
  const pdf = await text('RISKY', 4);
  const { context } = pdf;
  pdf.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);
  const own = await pdf.embedFont(readFileSync('node_modules/@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf'), { subset: true });
  const [first, second, third, fourth] = pdf.getPages() as [PDFPage, PDFPage, PDFPage, PDFPage];
  first.drawText('Résumé with an own font', { x: 40, y: 300, size: 18, font: own });
  second.drawRectangle({ x: 40, y: 200, width: 200, height: 100, color: cmyk(0.1, 0.9, 0.8, 0), opacity: 0.5 });
  const add = (page: PDFPage, content: string) => page.node.addContentStream(context.register(context.stream(content)));
  const list = (page: PDFPage, kind: string, name: string, value: object) => {
    const resources = page.node.Resources()!;
    const entries = resources.lookupMaybe(PDFName.of(kind), PDFDict) ?? context.obj({});
    entries.set(PDFName.of(name), context.obj(value as never));
    resources.set(PDFName.of(kind), entries);
  };
  list(third, 'Font', 'Lost', { Type: 'Font', Subtype: 'Type1', BaseFont: 'Lostfont', Encoding: 'WinAnsiEncoding', FirstChar: 32, LastChar: 126, Widths: Array.from({ length: 95 }, () => 600) });
  add(third, 'BT /Lost 20 Tf 40 300 Td (LOSTFONT words) Tj ET');
  const layer = context.register(context.obj({ Type: 'OCG', Name: PDFString.of('Draft') }));
  list(fourth, 'Properties', 'Layer', layer);
  add(fourth, '/OC /Layer BDC 0 0 1 rg 40 200 90 60 re f EMC');
  const link = (action: object) => context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [40, 40, 200, 60], A: action as never }));
  fourth.node.set(PDFName.of('Annots'), context.obj([link({ S: 'URI', URI: PDFString.of('https://example.org/') }), link({ S: 'JavaScript', JS: PDFString.of('app.alert(1)') })]));
  pdf.catalog.set(PDFName.of('OCProperties'), context.obj({ OCGs: [layer], D: { Order: [], AS: [] } }));
  pdf.catalog.set(PDFName.of('OpenAction'), context.obj({ S: 'JavaScript', JS: PDFString.of('app.alert(2)') }));
  pdf.addJavaScript('start', 'app.alert(3)');
  await pdf.attach(new TextEncoder().encode('The text of the attached file'), 'notes.txt', { mimeType: 'text/plain', description: 'Notes', creationDate: new Date(0), modificationDate: new Date(0) });
  pdf.setAuthor('Meranti & Sons');
  return pdf;
}

async function heavy(): Promise<PDFDocument> {
  const pdf = await text('HEAVY', 2);
  const large = await pdf.embedPng(photo(1500, 2000));
  pdf.getPage(0).drawImage(large, { x: 40, y: 40, width: 300, height: 400 });
  pdf.getPage(1).drawImage(large, { x: 40, y: 40, width: 150, height: 200 });
  return pdf;
}

/** Fields that wait for a signature: one on a plain page, one on a page that is stored sideways and cut, and one that nobody can see. */
async function toSign(): Promise<PDFDocument> {
  const pdf = await text('DEED', 3);
  const [, second, third] = pdf.getPages() as [PDFPage, PDFPage, PDFPage];
  second.setRotation(degrees(90));
  second.setCropBox(50, 100, 500, 600);
  third.setRotation(degrees(180));
  const fields = ([['Buyer', 0, [320, 60, 540, 130]], ['Seller', 1, [420, 200, 490, 420]], ['Unseen', 0, [0, 0, 0, 0]]] as const).map(([name, index, rect]) => {
    const page = pdf.getPage(index);
    const field = pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: PDFString.of(name), F: 4, Rect: [...rect], P: page.ref }));
    page.node.addAnnot(field);
    return field;
  });
  pdf.catalog.set(PDFName.of('AcroForm'), pdf.context.register(pdf.context.obj({ Fields: fields })));
  return pdf;
}

/** The first signature of this file allows no change after it. It holds no real signature, because nobody looks at that here. */
async function final(): Promise<PDFDocument> {
  const pdf = await text('FINAL', 1);
  const rule = { Type: 'SigRef', TransformMethod: 'DocMDP', TransformParams: { Type: 'TransformParams', P: 1, V: PDFName.of('1.2') } };
  const signature = pdf.context.register(pdf.context.obj({ Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached', Reference: [rule] }));
  const field = pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: PDFString.of('First'), F: 132, Rect: [0, 0, 0, 0], V: signature }));
  pdf.getPage(0).node.addAnnot(field);
  pdf.catalog.set(PDFName.of('AcroForm'), pdf.context.obj({ Fields: [field], SigFlags: 3 }));
  pdf.catalog.set(PDFName.of('Perms'), pdf.context.obj({ DocMDP: signature }));
  return pdf;
}

export async function makeFixtures(): Promise<void> {
  if (existsSync(join(FILES, 'done'))) return;
  mkdirSync(FILES, { recursive: true });
  const save = (name: string, bytes: Uint8Array | string) => writeFileSync(join(FILES, name), bytes);
  const small = await (await text('SMALL', 5)).save();
  save('small.pdf', small);
  save('other.pdf', await (await text('OTHER', 3)).save());
  save('one.pdf', await (await text('ONE', 1)).save());
  save('long.pdf', await (await text('LONG', 240)).save());
  save('scanned.pdf', await (await scanned()).save());
  save('chinese.pdf', await (await chinese()).save());
  save('chinese-no-font.pdf', withoutFont());
  save('mixed.pdf', await (await mixed()).save());
  save('contract-old.pdf', await (await contract(false)).save());
  save('contract-new.pdf', await (await contract(true)).save());
  save('form.pdf', await (await form()).save());
  save('questions.pdf', await (await questions()).save());
  save('boxes.pdf', await (await boxes()).save());
  save('shared.pdf', shared());
  save('heavy.pdf', await (await heavy()).save());
  save('colours.pdf', colours());
  save('comments.pdf', await (await comments()).save());
  save('risky.pdf', await (await risky()).save());
  const deed = await (await toSign()).save();
  save('to-sign.pdf', deed);
  save('to-sign-table.pdf', (await qpdf({ 'in.pdf': deed }, ['in.pdf', '--object-streams=disable', 'out.pdf'])).out!);
  save('final.pdf', await (await final()).save());
  makeCertificates(CERTIFICATES);
  save('secrets.pdf', await (await secrets()).save());
  const lock = async (...args: string[]): Promise<Uint8Array> => {
    const own = args.filter((arg) => arg !== '--object-streams=disable');
    return (await qpdf({ 'in.pdf': small }, ['in.pdf', ...(own.length < args.length ? ['--object-streams=disable'] : []), '--encrypt', ...own, '--', 'out.pdf'])).out!;
  };
  save('locked.pdf', await lock(`--user-password=${USER_PASSWORD}`, `--owner-password=${OWNER_PASSWORD}`, '--bits=256'));
  save('restricted.pdf', await lock('--user-password=', `--owner-password=${OWNER_PASSWORD}`, '--bits=256', '--print=none', '--modify=none', '--extract=n'));
  save('damaged.pdf', small.slice(0, Math.floor(small.length / 2)));
  // A plain file with a wrong cross-reference table. Readers can rebuild it.
  const plain = (await qpdf({ 'in.pdf': small }, ['in.pdf', '--object-streams=disable', 'out.pdf'])).out!;
  save('wrong-table.pdf', Buffer.from(Buffer.from(plain).toString('latin1').replace(/startxref\n\d+/, 'startxref\n7'), 'latin1'));
  const locked = Buffer.from(await lock(`--user-password=${USER_PASSWORD}`, `--owner-password=${OWNER_PASSWORD}`, '--bits=256', '--object-streams=disable')).toString('latin1');
  save('locked-wrong-table.pdf', Buffer.from(locked.replace(/startxref\n\d+/, 'startxref\n7'), 'latin1'));
  // Files that a download left without their end. One keeps its objects in the open, the other packs them for the web.
  const cut = async (name: string, share: number, ...args: string[]) => {
    const { out } = await qpdf({ 'in.pdf': readFileSync(join(FILES, `${name}.pdf`)) }, ['in.pdf', ...args, 'out.pdf']);
    save(`cut-${name}.pdf`, out!.slice(0, Math.floor(out!.length * share)));
  };
  await cut('chinese', 0.6, '--object-streams=disable');
  await cut('long', 0.6, '--object-streams=generate', '--linearize');
  await cut('form', 0.99, '--object-streams=disable');
  // The index is right, but some bytes in the middle of a picture are wrong.
  const spoiled = Buffer.from(readFileSync(join(FILES, 'colours.pdf')));
  spoiled.fill(0x55, spoiled.indexOf('/Subtype /Image') + 260, spoiled.indexOf('/Subtype /Image') + 300);
  save('spoiled.pdf', spoiled);
  save('empty.pdf', '');
  save('notes.txt.pdf', 'This is not a PDF file.');
  save('done', '');
}
