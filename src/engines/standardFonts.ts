import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import type { StandardFont, StandardName } from '../core/archive/standardFonts.ts';
import { readCff } from '../core/fonts/cff.ts';
import { withWidths } from '../core/fonts/cffWidths.ts';
import { getPdfium } from './pdfium.ts';

/** PDFium holds free fonts for the 14 standard names. This takes them out, so that an archive file can hold them. */

const [TEXT, NEARLY] = [1, 0.5];
/** The name and the width of each sign. The library keeps this table for its own use, so its types do not show it. */
interface Table { font: { CharMetrics: { N: string; WX: number }[] }; encoding: { supportedCodePoints: number[]; encodeUnicodeCodePoint: (letter: number) => { code: number; name: string } } }

async function fontData(sample: Uint8Array): Promise<Uint8Array[]> {
  const lib = await getPdfium();
  const { malloc, free } = lib.pdfium.wasmExports;
  const heap = () => (lib.pdfium as unknown as { HEAPU8: Uint8Array }).HEAPU8;
  const file = malloc(sample.length);
  heap().set(sample, file);
  const doc = lib.FPDF_LoadMemDocument(file, sample.length, '');
  const page = lib.FPDF_LoadPage(doc, 0);
  const size = malloc(8);
  const out: Uint8Array[] = [];
  for (let i = 0; i < lib.FPDFPage_CountObjects(page); i += 1) {
    const object = lib.FPDFPage_GetObject(page, i);
    if (lib.FPDFPageObj_GetType(object) !== TEXT) continue;
    const font = lib.FPDFTextObj_GetFont(object);
    lib.FPDFFont_GetFontData(font, 0, 0, size);
    const length = lib.pdfium.getValue(size, 'i32');
    const at = malloc(length);
    lib.FPDFFont_GetFontData(font, at, length, size);
    out.push(heap().slice(at, at + length));
    free(at);
  }
  lib.FPDF_ClosePage(page);
  lib.FPDF_CloseDocument(doc);
  free(size);
  free(file);
  return out;
}

export async function standardFonts(names: StandardName[]): Promise<Map<StandardName, StandardFont>> {
  if (!names.length) return new Map();
  const pdf = await PDFDocument.create();
  const page = pdf.addPage();
  const tables: Table[] = [];
  for (const name of names) {
    const font = await pdf.embedFont(name as StandardFonts);
    page.drawText(String.fromCodePoint(font.getCharacterSet().find((letter) => letter > 32)!), { x: 20, y: 20, size: 12, font });
    tables.push((font as unknown as { embedder: Table }).embedder);
  }
  const files = await fontData(await pdf.save());
  return new Map(names.map((name, i) => {
    const { font, encoding } = tables[i]!;
    const first = readCff(files[i]!);
    // A few signs of these fonts are too wide. The numbers of the standard count, because every reader places the text with them.
    const wrong = font.CharMetrics.filter(({ N, WX }) => {
      const sign = first.named!(N);
      return sign !== null && Math.abs((first.width(sign) ?? 0) - WX) > NEARLY;
    });
    const data = (wrong.length ? withWidths(files[i]!, Object.fromEntries(wrong.map(({ N, WX }) => [N, WX]))) : null) ?? files[i]!;
    let order: (string | null)[] | null = null;
    if (name === 'Symbol' || name === 'ZapfDingbats') {
      order = Array.from({ length: 256 }, () => null);
      for (const letter of encoding.supportedCodePoints) {
        const sign = encoding.encodeUnicodeCodePoint(letter);
        order[sign.code] = sign.name;
      }
    }
    return [name, { data, program: readCff(data), order }];
  }));
}
