import { missingStandardFonts } from '../core/archive/standardFonts.ts';
import { differentAreas } from '../core/compare/look.ts';
import { Problem } from '../core/errors.ts';
import type { Area } from '../core/layout/page.ts';
import type { Mark } from '../core/marks.ts';
import { cover, hasSigns } from '../core/redact/look.ts';
import { redact, type Redacted } from '../core/redact/redact.ts';
import { isIn, letterArea } from '../core/redact/touch.ts';
import type { Plan } from '../core/types.ts';
import { drawMarks } from './draw.ts';
import { drawPages, type Changes } from './drawnPages.ts';
import { layOver } from './layOver.ts';
import { FLAT, flatCopy, readObjects, writeObjects } from './objects.ts';
import { paintPictures } from './paintedPictures.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import type { Qpdf } from './qpdf.ts';
import { checked, eachWhole } from './sources.ts';
import { standardFonts } from './standardFonts.ts';

/** Removes what lies in the marked areas, checks the result with a second engine, and only then draws the boxes. */

const [BASE, CLEAN] = ['/base.pdf', '/clean.pdf'];
/** Two pixels for one point: small letters are still letters. */
const LOOK = 2;
/** The two engines can place a letter a little differently. */
const [NEARLY, AROUND] = [0.8, 2];
const MOST_ROUNDS = 3;
/** Pictures are stored again, so their colors can change by a few steps. */
const COLOR_STEPS = 24;

/** The pages with a letter or a drawing in an area, and the pages that look different elsewhere. */
async function badPages(before: PdfiumDoc, bytes: Uint8Array, areas: ReadonlyMap<number, Area[]>, gone: Redacted['gone'], skip: ReadonlySet<number>, progress: (share: number) => void): Promise<number[]> {
  const after = await PdfiumDoc.open(bytes, '');
  const out: number[] = [];
  try {
    for (let page = 1; page <= before.pageCount; page += 1) {
      if (skip.has(page)) continue;
      progress(page / before.pageCount);
      const holes = areas.get(page) ?? [];
      const scale = holes.length ? LOOK : 1;
      const [old, now] = [await before.render(page, scale, 'comments'), await after.render(page, scale, 'comments')];
      const isLeft = holes.length > 0 && (after.text(page).letters.some((letter) => letter.text.trim() && isIn(letter, holes, NEARLY)) || holes.some((hole) => hasSigns(now, hole, scale)));
      for (const image of [old, now]) {
        cover(image, holes, scale, '#ffffff', AROUND);
        cover(image, gone.get(page) ?? [], scale, '#ffffff', AROUND);
      }
      if (isLeft || differentAreas(old, now, scale, COLOR_STEPS).length) out.push(page);
    }
  } finally {
    after.close();
  }
  return out;
}

/** The last look at the finished file. */
async function mustBeEmpty(bytes: Uint8Array, areas: ReadonlyMap<number, Area[]>, name: string): Promise<void> {
  const doc = await PdfiumDoc.open(bytes, '').catch(() => { throw new Problem('check-failed', name); });
  try {
    for (const [page, holes] of areas) if (doc.text(page).letters.some((letter) => letter.text.trim() && isIn(letter, holes, NEARLY))) throw new Problem('redact-failed', name);
  } finally {
    doc.close();
  }
}

async function withBoxes(qpdf: Qpdf, bytes: Uint8Array, doc: PdfiumDoc, areas: ReadonlyMap<number, Area[]>, drawn: ReadonlySet<number>, color: string): Promise<Uint8Array<ArrayBuffer>> {
  const pages = [...areas.keys()].filter((page) => !drawn.has(page)).sort((a, b) => a - b);
  if (!pages.length) return new Uint8Array(bytes);
  const boxes = pages.flatMap((page) => areas.get(page)!.map(({ x, y, right, bottom }, n): Mark => ({
    id: `${page}-${n}`, page, kind: 'shape', shape: 'rect', x, y, width: right - x, height: bottom - y, color, line: 0, fill: color, opacity: 1, from: [0, 0], to: [1, 1],
  })));
  qpdf.write(CLEAN, bytes);
  const layer = await drawMarks(boxes, Array.from({ length: doc.pageCount }, (_, i) => doc.pageSize(i + 1)), []);
  return layOver(qpdf, CLEAN, layer.bytes, layer.pages, false);
}

export function redactFiles({ outputs, color, keepBookmarks }: Extract<Plan, { kind: 'redact' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  return eachWhole(outputs, files, { ...report, progress: () => {} }, async (qpdf, path, output, file) => {
    const start = outputs.indexOf(output);
    const progress = (share: number) => report.progress(Math.round((start + share) * 1000), outputs.length * 1000);
    const areas = new Map(output.pages.filter((page) => page.areas.length).map((page) => [page.page, page.areas]));
    const doc = await flatCopy(qpdf, path);
    const change: Changes = {
      // Half a letter beside a box could still be read, so the box covers all of it.
      paint: (page, image, scale) => {
        const holes = areas.get(page) ?? [];
        cover(image, [...holes, ...doc.text(page).letters.filter((letter) => letter.text.trim() && isIn(letter, holes)).map(letterArea)], scale, color);
      },
      words: (page, text) => ({ ...text, letters: text.letters.filter((letter) => !isIn(letter, areas.get(page) ?? [])) }),
    };
    try {
      const drawn = new Set<number>();
      for (let round = 0; round < MOST_ROUNDS; round += 1) {
        const from = drawn.size ? BASE : FLAT;
        if (drawn.size) qpdf.write(BASE, await drawPages(qpdf, FLAT, doc, [...drawn].sort((a, b) => a - b), change));
        const { objects, pages } = readObjects(qpdf, from);
        const { faults, gone, pictures } = redact(objects, pages, { areas, drawn, keepBookmarks, standard: await standardFonts(missingStandardFonts(objects)) });
        const bad = [...new Set([...faults, ...(await paintPictures(qpdf, from, objects, pictures, color))])];
        const bytes = bad.length ? null : writeObjects(qpdf, from, objects);
        const next = bytes ? await badPages(doc, bytes, areas, gone, drawn, progress) : bad;
        if (bytes && !next.length) {
          const done = await withBoxes(qpdf, bytes, doc, areas, drawn, color);
          await mustBeEmpty(done, areas, file.name);
          if (drawn.size) report.note('redact-drawn', file.name, { pages: [...drawn].sort((a, b) => a - b) });
          return await checked(output.name, done, doc.pageCount);
        }
        if (next.every((page) => drawn.has(page))) break;
        for (const page of next) drawn.add(page);
      }
      throw new Problem('redact-failed', file.name);
    } finally {
      doc.close();
    }
  });
}
