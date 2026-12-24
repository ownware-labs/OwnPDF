import { PDFArray, PDFDocument, PDFHexString, PDFName } from '@cantoo/pdf-lib';
import { blankFont } from '../core/ocr/blankFont.ts';
import { TO_UNICODE, layerCommands } from '../core/ocr/textLayer.ts';
import type { ReadLine } from '../core/ocr/words.ts';
import type { PageFacts } from '../core/types.ts';

/** Every number from 0 to 65535 leads to the second, empty sign of the font. */
const SIGN_MAP = Uint8Array.from({ length: 131_072 }, (_, i) => i % 2);

/** A PDF with one page for each read page. It holds only text that nobody can see. */
export async function textLayerPdf(pages: { size: PageFacts; lines: ReadLine[] }[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const { context } = pdf;
  const name = PDFName.of('OwnPDFBlank');
  const font = blankFont();
  const descriptor = context.register(context.obj({
    Type: 'FontDescriptor', FontName: name, Flags: 5, FontBBox: [0, -200, 500, 800], ItalicAngle: 0, Ascent: 800, Descent: -200, CapHeight: 700, StemV: 80,
    FontFile2: context.register(context.flateStream(font, { Length1: font.length })),
  }));
  const signs = context.register(context.obj({
    Type: 'Font', Subtype: 'CIDFontType2', BaseFont: name, CIDSystemInfo: { Registry: PDFHexString.fromText('Adobe'), Ordering: PDFHexString.fromText('Identity'), Supplement: 0 },
    DW: 500, FontDescriptor: descriptor, CIDToGIDMap: context.register(context.flateStream(SIGN_MAP)),
  }));
  const letters = context.register(context.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: name, Encoding: 'Identity-H', DescendantFonts: [signs], ToUnicode: context.register(context.flateStream(TO_UNICODE)) }));
  for (const { size, lines } of pages) {
    const page = pdf.addPage([size.width, size.height]);
    page.node.set(PDFName.of('Resources'), context.obj({ Font: { Blank: letters } }));
    const commands = PDFArray.withContext(context);
    commands.push(context.register(context.flateStream(layerCommands(lines, size.height, 'Blank'))));
    page.node.set(PDFName.of('Contents'), commands);
  }
  return pdf.save();
}
