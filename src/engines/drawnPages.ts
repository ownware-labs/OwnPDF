import { PDFDocument } from '@cantoo/pdf-lib';
import { isDict, type Dict } from '../core/archive/objects.ts';
import { hiddenLines } from '../core/archive/pictureText.ts';
import { Problem } from '../core/errors.ts';
import type { PageText } from '../core/layout/page.ts';
import { changeFile } from '../core/qpdfArgs.ts';
import { encodeJpeg } from './jpeg.ts';
import { layOver } from './layOver.ts';
import { readJson } from './pageObjects.ts';
import type { PdfiumDoc } from './pdfium.ts';
import type { Qpdf } from './qpdf.ts';
import { textLayerPdf } from './textLayer.ts';

/** Turns pages into pictures, for pages that a tool cannot change in another safe way. */

const [SCALE, QUALITY] = [200 / 72, 90];

/** What must change on a page before it becomes a picture. */
export interface Changes { paint: (page: number, image: ImageData, scale: number) => void; words: (page: number, text: PageText) => PageText }
const NO_CHANGES: Changes = { paint: () => {}, words: (_, text) => text };

/** Replaces the content of some pages with a picture of it. The words stay in the page, but nobody sees them. */
export async function drawPages(qpdf: Qpdf, path: string, doc: PdfiumDoc, numbers: number[], change = NO_CHANGES): Promise<Uint8Array<ArrayBuffer>> {
  const { qpdf: [{ maxobjectid }, found], pages } = readJson(qpdf, path, ['--json-key=qpdf', '--json-key=pages']);
  const empty = Object.fromEntries(numbers.map((number) => {
    const ref = pages[number - 1]!.object;
    const page = found[`obj:${ref}`]!.value;
    if (!isDict(page as Dict)) throw new Problem('damaged');
    const rest = Object.fromEntries(Object.entries(page!).filter(([key]) => !['/Group', '/StructParents'].includes(key)));
    return [ref, { value: { ...rest, '/Contents': [], '/Resources': {} } }];
  }));
  qpdf.write('/empty.json', new TextEncoder().encode(JSON.stringify(changeFile(maxobjectid, empty))));
  qpdf.run([path, '--update-from-json=/empty.json', '--object-streams=generate', '/empty.pdf']);
  const pictures = await PDFDocument.create();
  const texts: Parameters<typeof textLayerPdf>[0] = [];
  for (const number of numbers) {
    const size = doc.pageSize(number);
    const image = await doc.render(number, SCALE, 'comments');
    change.paint(number, image, SCALE);
    const picture = await pictures.embedJpg((await encodeJpeg(image, QUALITY)).bytes);
    pictures.addPage([size.width, size.height]).drawImage(picture, { x: 0, y: 0, ...size });
    texts.push({ size, lines: hiddenLines(change.words(number, doc.text(number))) });
  }
  const drawn = layOver(qpdf, '/empty.pdf', await pictures.save(), numbers, false);
  const written = numbers.filter((_, i) => texts[i]!.lines.length);
  if (!written.length) return drawn;
  qpdf.write('/drawn.pdf', drawn);
  return layOver(qpdf, '/drawn.pdf', await textLayerPdf(texts.filter(({ lines }) => lines.length)), written, false);
}
