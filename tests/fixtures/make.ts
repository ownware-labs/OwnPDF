import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, PDFName, PDFString, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { qpdf } from '../qpdf.ts';

/** Writes the sample PDFs. They are made on each machine, so no large file is in the repository. */

const here = dirname(fileURLToPath(import.meta.url));
export const FILES = join(here, 'files');
export const IMAGES = join(here, 'images');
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
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(readFileSync(FONT), { subset: false });
  for (const line of ['合同第一页', '付款条件第二页']) pdf.addPage([595, 842]).drawText(line, { x: 60, y: 700, size: 40, font });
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
  let file = '%PDF-1.7\n';
  const table = objects.map((body, i) => {
    const at = String(file.length).padStart(10, '0');
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return `${at} 00000 n \n`;
  });
  return `${file}xref\n0 8\n0000000000 65535 f \n${table.join('')}trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${file.length}\n%%EOF\n`;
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
  save('form.pdf', await (await form()).save());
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
  save('empty.pdf', '');
  save('notes.txt.pdf', 'This is not a PDF file.');
  save('done', '');
}
