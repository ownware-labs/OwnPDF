import { missingStandardFonts } from '../core/archive/standardFonts.ts';
import type { BlockEdit } from '../core/edit/blocks.ts';
import { changePage, keyOf, type PageResult } from '../core/edit/change.ts';
import { isStuck, judge, replacedWords } from '../core/edit/check.ts';
import { Problem } from '../core/errors.ts';
import { wholeArgs } from '../core/qpdfArgs.ts';
import type { Plan } from '../core/types.ts';
import { drawMarks } from './draw.ts';
import { measureWords } from './fonts.ts';
import { layOver } from './layOver.ts';
import { readObjects, writeObjects } from './objects.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import type { Qpdf } from './qpdf.ts';
import { checked, eachFile } from './sources.ts';
import { standardFonts } from './standardFonts.ts';

/** Changes texts that are on the pages already, and checks each changed page with a second engine. */

const [WHOLE, EDITED] = ['/whole.pdf', '/edited.pdf'];
/** Two pixels for one point: the check must see a small dot. */
const LOOK = 2;
async function write(qpdf: Qpdf, before: PdfiumDoc, pages: ReadonlyMap<number, BlockEdit[]>, plain: ReadonlySet<number>): Promise<{ bytes: Uint8Array<ArrayBuffer>; results: Map<number, PageResult> }> {
  const { objects, pages: refs } = readObjects(qpdf, WHOLE);
  const standard = await standardFonts(missingStandardFonts(objects));
  const changes = [...pages].map(([page, edits]) => ({ page, change: changePage(objects, objects.dict(refs[page - 1])!, edits, standard, plain.has(page)) }));
  const stuck = changes.find(({ change }) => change.stuck !== null);
  if (stuck) throw new Problem('text-stuck', stuck.change.stuck!);
  const words = new Map(changes.flatMap(({ change }) => change.measure.map((word) => [keyOf(word), word])));
  const widths = await measureWords([...words.values()]);
  const known = new Map([...words.keys()].map((key, i) => [key, widths[i]!]));
  const results = new Map(changes.map(({ page, change }) => [page, change.finish(known)]));
  const bytes = writeObjects(qpdf, WHOLE, objects);
  const marks = [...results.values()].flatMap((result) => result.marks);
  if (!marks.length) return { bytes, results };
  qpdf.write(EDITED, bytes);
  const layer = await drawMarks(marks, Array.from({ length: before.pageCount }, (_, i) => before.pageSize(i + 1)), []);
  return { bytes: layOver(qpdf, EDITED, layer.bytes, layer.pages, false), results };
}

export function editTexts({ outputs }: Extract<Plan, { kind: 'edit-text' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  return eachFile(outputs, files, report, async (qpdf, source, output, file) => {
    qpdf.run(wholeArgs(source, WHOLE, output.only === null ? undefined : String(output.only)));
    const pages = new Map<number, BlockEdit[]>();
    for (const edit of output.edits) {
      const page = output.only === null ? edit.page : 1;
      pages.set(page, [...(pages.get(page) ?? []), { ...edit, page }]);
    }
    const before = await PdfiumDoc.open(qpdf.read(WHOLE), '');
    try {
      const plain = new Set<number>();
      for (;;) {
        const { bytes, results } = await write(qpdf, before, pages, plain);
        const after = await PdfiumDoc.open(bytes, '').catch(() => { throw new Problem('check-failed', file.name); });
        const weak: number[] = [];
        try {
          for (const [page, result] of results) {
            const verdict = judge(await before.render(page, LOOK, 'comments'), await after.render(page, LOOK, 'comments'), LOOK, after.text(page).letters, result);
            if (isStuck(verdict, plain.has(page))) throw new Problem('text-stuck', pages.get(page)![0]!.block.text);
            if (verdict === 'weak') weak.push(page);
          }
        } finally {
          after.close();
        }
        if (weak.length) {
          for (const page of weak) plain.add(page);
          continue;
        }
        const others = replacedWords(output.edits, results.values());
        if (others) report.note('font-replaced', others);
        return await checked(output.name, bytes, before.pageCount);
      }
    } finally {
      before.close();
    }
  });
}
