import { Problem } from '../core/errors.ts';
import { padPage, withExtension } from '../core/fileNames.ts';
import { fingerprint, jpegChannels } from '../core/jpeg.ts';
import type { Plan } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { encode } from './images.ts';
import { PdfiumDoc, type Picture } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';

export const openJobPdf = async (files: JobFile[], id: string): Promise<PdfiumDoc> => {
  const file = files.find((entry) => entry.id === id)!;
  return PdfiumDoc.open(await bytesOf(file.blob), file.password);
};

export async function renderPages(plan: Extract<Plan, { kind: 'render' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const total = plan.files.reduce((sum, file) => sum + file.pages.length, 0);
  const type = plan.format === 'jpg' ? 'image/jpeg' : 'image/png';
  const out: OutputFile[] = [];
  for (const file of plan.files) {
    const doc = await openJobPdf(files, file.fileId);
    for (const page of file.pages) {
      report.progress(out.length, total);
      const name = withExtension(doc.pageCount > 1 ? `${file.baseName} ${padPage(page, doc.pageCount)}` : file.baseName, plan.format);
      out.push({ name, blob: await encode(await doc.render(page, plan.dpi / 72), type), pages: null });
    }
    doc.close();
  }
  return out;
}

/** A grey or colour JPEG is saved exactly as it is stored. Everything else becomes a PNG. */
async function save(picture: Picture): Promise<{ blob: Blob; extension: string }> {
  const channels = picture.jpeg ? jpegChannels(picture.jpeg) : 0;
  if (picture.jpeg && (channels === 1 || channels === 3)) return { blob: new Blob([picture.jpeg], { type: 'image/jpeg' }), extension: 'jpg' };
  return { blob: await encode(picture.pixels(), 'image/png'), extension: 'png' };
}

export async function extractPictures(plan: Extract<Plan, { kind: 'extract-images' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  let index = 0;
  for (const file of plan.files) {
    const doc = await openJobPdf(files, file.fileId);
    const seen = new Set<string>();
    for (let page = 1; page <= doc.pageCount; page += 1) {
      report.progress(index * 1000 + Math.round((page / doc.pageCount) * 1000), plan.files.length * 1000);
      let onPage = 0;
      await doc.eachPicture(page, async (picture) => {
        if (Math.min(picture.width, picture.height) < plan.minSide) return;
        const { blob, extension } = await save(picture);
        const mark = fingerprint(await bytesOf(blob));
        if (seen.has(mark)) return;
        seen.add(mark);
        onPage += 1;
        out.push({ name: withExtension(`${file.baseName} ${padPage(page, doc.pageCount)}-${onPage}`, extension), blob, pages: null });
      });
    }
    doc.close();
    index += 1;
    if (!seen.size && plan.files.length > 1) report.note('no-images', file.baseName);
  }
  if (!out.length) throw new Problem('no-images');
  return out;
}
