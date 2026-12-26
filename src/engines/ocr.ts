import { Problem, type ProblemCode } from '../core/errors.ts';
import { othersGoOn } from '../core/lists.ts';
import { toGrey } from '../core/ocr/greyMap.ts';
import { isDoubtful } from '../core/ocr/turning.ts';
import { pagesToRead } from '../core/ocr/words.ts';
import { rotateArgs } from '../core/qpdfArgs.ts';
import type { Plan } from '../core/types.ts';
import { layOver } from './layOver.ts';
import { OcrPool } from './ocrPool.ts';
import type { ReadPicture } from './ocrProtocol.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import type { Qpdf } from './qpdf.ts';
import { checked, eachWhole } from './sources.ts';
import { textLayerPdf } from './textLayer.ts';

/** Reads scanned pages and puts the words under the eyes of the reader, as text that can be searched and copied. */

type OcrPlan = Extract<Plan, { kind: 'ocr' }>;
/** Tesseract works best with 300 dots for each inch. */
const SCALE = 300 / 72;
const LONGEST = 5000;

async function readPages(doc: PdfiumDoc, pool: OcrPool, { which, turn }: OcrPlan, progress: (share: number) => void): Promise<Map<number, ReadPicture>> {
  const pages = pagesToRead(Array.from({ length: doc.pageCount }, (_, i) => doc.text(i + 1)), which);
  const found = new Map<number, ReadPicture>();
  await pool.each(pages, turn, async (page) => {
    const { width, height } = doc.pageSize(page);
    const scale = Math.min(SCALE, LONGEST / Math.max(width, height));
    // Real text on the page stays as it is, so it must not be read a second time.
    const image = await doc.render(page, scale, 'text');
    return { image: toGrey(image.data, image.width, image.height), scale };
  }, (page, result) => {
    found.set(page, result);
    progress(found.size / pages.length);
  });
  return found;
}

async function addText(qpdf: Qpdf, path: string, found: Map<number, ReadPicture>, doc: PdfiumDoc): Promise<Uint8Array<ArrayBuffer>> {
  const turns = Array.from({ length: doc.pageCount }, (_, i) => ({ fileId: '', page: i + 1, turn: found.get(i + 1)?.turn ?? 0 }));
  const rotations = rotateArgs(turns);
  if (rotations.length) qpdf.run([path, ...rotations, '/turned.pdf']);
  const pages = [...found].filter(([, { lines }]) => lines.length).sort(([a], [b]) => a - b);
  const layer = await textLayerPdf(pages.map(([page, { lines, turn }]) => {
    const { width, height } = doc.pageSize(page);
    return { lines, size: turn % 180 ? { width: height, height: width } : { width, height } };
  }));
  return layOver(qpdf, rotations.length ? '/turned.pdf' : path, layer, pages.map(([page]) => page), false);
}

export async function readScans(plan: OcrPlan, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const pool = new OcrPool(plan.languages);
  const { outputs } = plan;
  try {
    return await eachWhole(outputs, files, { ...report, progress: () => {} }, async (qpdf, path, output, file) => {
      const doc = await PdfiumDoc.open(qpdf.read(path), '');
      try {
        const found = await readPages(doc, pool, plan, (share) => report.progress(Math.round((outputs.indexOf(output) + share) * 1000), outputs.length * 1000));
        const read = [...found.values()].filter(({ lines }) => lines.length);
        const problem: ProblemCode | null = !found.size ? 'has-text' : !read.length ? 'nothing-read' : null;
        if (problem) {
          const error = new Problem(problem);
          if (!othersGoOn('read', error, outputs.length)) throw error;
          report.note(problem, file.name);
          return await checked(output.name, qpdf.read(path), doc.pageCount);
        }
        const hard = [...found].flatMap(([page, { lines, stopped }]) => (stopped || isDoubtful(lines) ? [page] : [])).sort((a, b) => a - b);
        if (hard.length) report.note('hard-to-read', file.name, { pages: hard });
        return await checked(output.name, await addText(qpdf, path, found, doc), doc.pageCount);
      } finally {
        doc.close();
      }
    });
  } finally {
    pool.close();
  }
}
