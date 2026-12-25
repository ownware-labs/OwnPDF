import { missingStandardFonts } from '../core/archive/standardFonts.ts';
import { differentAreas } from '../core/compare/look.ts';
import type { BlockEdit } from '../core/edit/blocks.ts';
import { changePage, keyOf, type PageResult } from '../core/edit/change.ts';
import { isAsWritten, isEmptyPlace } from '../core/edit/check.ts';
import { Problem } from '../core/errors.ts';
import { wholeArgs } from '../core/qpdfArgs.ts';
import type { Plan } from '../core/types.ts';
import { cover } from '../core/redact/look.ts';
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
/** More words than this do not help in a message. */
const MOST_WORDS = 6;

type Verdict = 'fine' | 'weak' | 'spoiled';

/** "weak": the font of the document did not write a new letter. "spoiled": something else on the page changed. */
async function judge(before: PdfiumDoc, after: PdfiumDoc, page: number, { areas, lines, fresh }: PageResult): Promise<Verdict> {
  const [old, now] = [await before.render(page, LOOK, 'comments'), await after.render(page, LOOK, 'comments')];
  const { letters } = after.text(page);
  if (fresh.some((area) => isEmptyPlace(now, area, LOOK)) || !lines.every((line) => isAsWritten(line, letters))) return 'weak';
  for (const image of [old, now]) cover(image, areas, LOOK, '#ffffff', 1);
  return differentAreas(old, now, LOOK).length ? 'spoiled' : 'fine';
}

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
            const verdict = await judge(before, after, page, result);
            // With the bundled fonts there is nothing more to try.
            if (verdict === 'spoiled' || (verdict === 'weak' && plain.has(page))) throw new Problem('text-stuck', pages.get(page)![0]!.block.text);
            if (verdict === 'weak') weak.push(page);
          }
        } finally {
          after.close();
        }
        if (weak.length) {
          for (const page of weak) plain.add(page);
          continue;
        }
        const kept = output.edits.some((edit) => edit.font === 'own');
        const others = kept ? [...new Set([...results.values()].flatMap((result) => result.marks.map((mark) => mark.text)))] : [];
        if (others.length) report.note('font-replaced', others.slice(0, MOST_WORDS).join(', ') + (others.length > MOST_WORDS ? ' …' : ''));
        return await checked(output.name, bytes, before.pageCount);
      }
    } finally {
      before.close();
    }
  });
}
