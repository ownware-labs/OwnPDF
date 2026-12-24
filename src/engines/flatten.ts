import { PDFDocument } from '@cantoo/pdf-lib';
import type { Plan } from '../core/types.ts';
import { encodeJpeg } from './jpeg.ts';
import { readJson } from './pageObjects.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import type { Qpdf } from './qpdf.ts';
import { OUT, checked, eachWhole } from './sources.ts';

const QUALITY = 88;
const DRAWN = '/drawn.pdf';

/** Makes form answers and comments a fixed part of the page. Links stay. "change" is a change file that comes first. */
export function flattenMarks(qpdf: Qpdf, path: string, change?: string): Uint8Array<ArrayBuffer> {
  const { acroform } = readJson(qpdf, path, ['--json-key=acroform']);
  // Some files leave the drawing of their answers to the reader. qpdf must draw them first.
  qpdf.run([path, ...(change ? [`--update-from-json=${change}`] : []), ...(acroform?.needappearances ? ['--generate-appearances'] : []), '--flatten-annotations=all', '--object-streams=generate', OUT]);
  return qpdf.read(OUT);
}

async function pagesAsPictures(doc: PdfiumDoc, dpi: number, progress: (page: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const pdf = await PDFDocument.create();
  for (let page = 1; page <= doc.pageCount; page += 1) {
    progress(page - 1);
    const { width, height } = doc.pageSize(page);
    const picture = await pdf.embedJpg((await encodeJpeg(await doc.render(page, dpi / 72), QUALITY)).bytes);
    pdf.addPage([width, height]).drawImage(picture, { x: 0, y: 0, width, height });
  }
  return new Uint8Array(await pdf.save());
}

export function flatten({ outputs, mode, dpi }: Extract<Plan, { kind: 'flatten' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  return eachWhole(outputs, files, report, async (qpdf, path, output) => {
    const doc = await PdfiumDoc.open(qpdf.read(path), '');
    try {
      const pages = doc.pageCount;
      const progress = (page: number) => { if (outputs.length === 1) report.progress(page, pages); };
      if (mode === 'pictures') return await checked(output.name, await pagesAsPictures(doc, dpi, progress), pages);
      const drawn = doc.drawComments();
      if (drawn) qpdf.write(DRAWN, doc.copy());
      return await checked(output.name, flattenMarks(qpdf, drawn ? DRAWN : path), pages);
    } finally {
      doc.close();
    }
  });
}
