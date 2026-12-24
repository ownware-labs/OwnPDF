import { cropPage, seenSize } from '../core/boxes.ts';
import type { Plan } from '../core/types.ts';
import { drawMarks } from './draw.ts';
import { layOver } from './layOver.ts';
import { readPages, writeChange } from './pageObjects.ts';
import type { JobFile, JobPicture, JobReport, OutputFile } from './protocol.ts';
import { OUT, checked, eachWhole } from './sources.ts';

/** Puts marks on the pages of each file. */
export function stamp({ outputs }: Extract<Plan, { kind: 'stamp' }>, files: JobFile[], pictures: JobPicture[], report: JobReport): Promise<OutputFile[]> {
  return eachWhole(outputs, files, report, async (qpdf, path, output) => {
    const { pages } = readPages(qpdf, path);
    const layer = await drawMarks(output.marks, pages.map((page) => seenSize(page.value)), pictures);
    return checked(output.name, layOver(qpdf, path, layer.bytes, layer.pages, output.under), pages.length);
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
