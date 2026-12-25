import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { toArchive, type ArchiveNeeds } from '../core/archive/archive.ts';
import { STEPS, printProfile, screenProfile } from '../core/archive/profiles.ts';
import { missingStandardFonts } from '../core/archive/standardFonts.ts';
import { differentAreas } from '../core/compare/look.ts';
import { Problem } from '../core/errors.ts';
import type { Plan } from '../core/types.ts';
import { drawPages } from './drawnPages.ts';
import { FLAT, flatCopy, readObjects, writeObjects } from './objects.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import { checked, eachWhole } from './sources.ts';
import { standardFonts } from './standardFonts.ts';

/** Writes PDF/A files. A page that breaks the rules in a way that nobody can correct becomes a picture with hidden text. */

const BASE = '/base.pdf';
const MOST_ROUNDS = 4;
/** Print colors get a profile with steps, so a color between two steps can move a little. */
const COLOR_STEPS = 24;

/** The look of every mix of print colors, as PDFium shows it. */
async function printColors(): Promise<Uint8Array> {
  const side = STEPS * STEPS;
  const pdf = await PDFDocument.create();
  const ink = (step: number) => Math.round((step / (STEPS - 1)) * 255);
  const mixes = Uint8Array.from({ length: side * side * 4 }, (_, i) => ink(Math.floor((i >> 2) / STEPS ** (3 - (i & 3))) % STEPS));
  const picture = pdf.context.register(pdf.context.flateStream(mixes, { Type: 'XObject', Subtype: 'Image', Width: side, Height: side, ColorSpace: 'DeviceCMYK', BitsPerComponent: 8 }));
  const page = pdf.addPage([side, side]);
  page.node.set(PDFName.of('Resources'), pdf.context.obj({ XObject: { P: picture } }));
  page.node.set(PDFName.of('Contents'), pdf.context.register(pdf.context.flateStream(`${side} 0 0 ${side} 0 0 cm /P Do`)));
  const doc = await PdfiumDoc.open(await pdf.save(), '');
  const { data } = await doc.render(1, 1);
  doc.close();
  return Uint8Array.from({ length: side * side * 3 }, (_, i) => data[Math.floor(i / 3) * 4 + (i % 3)]!);
}

/** The pages that look different after the change. */
async function changedPages(before: PdfiumDoc, bytes: Uint8Array, skip: ReadonlySet<number>, progress: (share: number) => void): Promise<number[]> {
  const after = await PdfiumDoc.open(bytes, '');
  const out: number[] = [];
  try {
    for (let page = 1; page <= before.pageCount; page += 1) {
      if (skip.has(page)) continue;
      progress(page / before.pageCount);
      if (differentAreas(await before.render(page, 1, 'comments'), await after.render(page, 1, 'comments'), 1, COLOR_STEPS).length) out.push(page);
    }
  } finally {
    after.close();
  }
  return out;
}

export async function writeArchive({ outputs, level }: Extract<Plan, { kind: 'archive' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const profiles = { screen: screenProfile(), print: printProfile(await printColors()) };
  const now = `${new Date().toISOString().slice(0, 19)}Z`;
  return eachWhole(outputs, files, { ...report, progress: () => {} }, async (qpdf, path, output, file) => {
    const start = outputs.indexOf(output);
    const progress = (share: number) => report.progress(Math.round((start + share) * 1000), outputs.length * 1000);
    const doc = await flatCopy(qpdf, path);
    try {
      const pictures = new Set<number>();
      for (let round = 0; round < MOST_ROUNDS; round += 1) {
        if (pictures.size) qpdf.write(BASE, await drawPages(qpdf, FLAT, doc, [...pictures].sort((a, b) => a - b)));
        const from = pictures.size ? BASE : FLAT;
        const { objects, pages } = readObjects(qpdf, from);
        const needs: ArchiveNeeds = { level, now, ...profiles, standard: await standardFonts(missingStandardFonts(objects)) };
        const { faults, droppedFiles } = toArchive(objects, pages, needs);
        const bad = faults.flatMap((fault, i) => (fault ? [i + 1] : []));
        const bytes = bad.length ? null : writeObjects(qpdf, from, objects, ['--force-version=1.7', '--newline-before-endstream']);
        const next = bytes ? await changedPages(doc, bytes, pictures, progress) : bad;
        if (bytes && !next.length) {
          if (pictures.size) report.note('pages-drawn', file.name, { pages: [...pictures].sort((a, b) => a - b) });
          if (droppedFiles) report.note('files-dropped', file.name);
          return await checked(output.name, bytes, doc.pageCount);
        }
        if (next.every((page) => pictures.has(page))) break;
        for (const page of next) pictures.add(page);
      }
      throw new Problem('archive-failed', file.name);
    } finally {
      doc.close();
    }
  });
}
