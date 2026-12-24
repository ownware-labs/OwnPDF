import { cropPage, placingPage, restorePage, seenSize } from '../core/boxes.ts';
import { layArgs } from '../core/qpdfArgs.ts';
import type { Plan } from '../core/types.ts';
import { drawMarks } from './draw.ts';
import { readPages, writeChange } from './pageObjects.ts';
import type { JobFile, JobPicture, JobReport, OutputFile } from './protocol.ts';
import { OUT, checked, eachWhole } from './sources.ts';

/** Puts marks on the pages of each file. The pages of the original stay as they are: the marks come as a second layer. */
export function stamp({ outputs }: Extract<Plan, { kind: 'stamp' }>, files: JobFile[], pictures: JobPicture[], report: JobReport): Promise<OutputFile[]> {
  return eachWhole(outputs, files, report, async (qpdf, path, output) => {
    const { last, pages } = readPages(qpdf, path);
    const layer = await drawMarks(output.marks, pages.map((page) => seenSize(page.value)), pictures);
    qpdf.write('/layer.pdf', layer.bytes);
    const placing = pages.flatMap(({ ref, value }, i) => {
      const next = layer.pages.includes(i + 1) ? placingPage(value) : null;
      return next ? [[ref, { value: next }] as const] : [];
    });
    const change = placing.length ? writeChange(qpdf, last, Object.fromEntries(placing)) : null;
    qpdf.run(layArgs(path, '/layer.pdf', layer.pages, output.under, change, OUT));
    if (change) {
      const changed = new Set(placing.map(([ref]) => ref));
      const now = readPages(qpdf, OUT);
      const back = pages.flatMap((page, i) => (changed.has(page.ref) ? [[now.pages[i]!.ref, { value: restorePage(now.pages[i]!.value, page.value) }] as const] : []));
      qpdf.run([OUT, `--update-from-json=${writeChange(qpdf, now.last, Object.fromEntries(back))}`, '--object-streams=generate', '/back.pdf']);
      return checked(output.name, qpdf.read('/back.pdf'), pages.length);
    }
    return checked(output.name, qpdf.read(OUT), pages.length);
  });
}

export function crop({ outputs }: Extract<Plan, { kind: 'crop' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  return eachWhole(outputs, files, report, async (qpdf, path, output) => {
    const { last, pages } = readPages(qpdf, path);
    const changed = pages.flatMap(({ ref, value }, i) => (output.boxes[i] ? [[ref, { value: cropPage(value, output.boxes[i]) }] as const] : []));
    qpdf.run([path, `--update-from-json=${writeChange(qpdf, last, Object.fromEntries(changed))}`, '--object-streams=generate', OUT]);
    return checked(output.name, qpdf.read(OUT), pages.length);
  });
}
