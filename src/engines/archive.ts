import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { toArchive, type ArchiveNeeds } from '../core/archive/archive.ts';
import { PdfObjects, isDict, type Dict } from '../core/archive/objects.ts';
import { keepNotes } from '../core/archive/clean.ts';
import { hiddenLines } from '../core/archive/pictureText.ts';
import { STEPS, printProfile, screenProfile } from '../core/archive/profiles.ts';
import { missingStandardFonts } from '../core/archive/standardFonts.ts';
import { differentAreas } from '../core/compare/look.ts';
import { Problem } from '../core/errors.ts';
import { changeFile, type QpdfJson } from '../core/qpdfArgs.ts';
import type { Plan } from '../core/types.ts';
import { flattenMarks } from './flatten.ts';
import { encodeJpeg } from './jpeg.ts';
import { layOver } from './layOver.ts';
import { readJson, writeChange } from './pageObjects.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import type { Qpdf } from './qpdf.ts';
import { OUT, checked, eachWhole } from './sources.ts';
import { standardFonts } from './standardFonts.ts';
import { textLayerPdf } from './textLayer.ts';

/** Writes PDF/A files. A page that breaks the rules in a way that nobody can correct becomes a picture with hidden text. */

const [FLAT, BASE] = ['/flat.pdf', '/base.pdf'];
const [PICTURE_DPI, QUALITY] = [200, 90];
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

/** Pictures stay packed. Everything else is needed to judge the file. */
const isNeeded = (dict: Dict): boolean => (dict['/Subtype'] === '/Image' ? JSON.stringify(dict['/Filter'] ?? '').includes('/JPXDecode') : dict['/Type'] !== '/EmbeddedFile');

function readObjects(qpdf: Qpdf, path: string): { objects: PdfObjects; pages: string[] } {
  const json = readJson(qpdf, path, ['--json-key=qpdf', '--json-key=pages']);
  const refs = Object.entries(json.qpdf[1]).flatMap(([key, { stream }]) => (stream && isNeeded(stream.dict as Dict) ? [key.slice(4)] : []));
  const streams = new Map<string, Uint8Array>();
  if (refs.length) {
    const { qpdf: [, found] } = readJson(qpdf, path, ['--json-key=qpdf', '--decode-level=generalized', '--json-stream-data=file', '--json-stream-prefix=/part', ...refs.map((ref) => `--json-object=${ref.replace(/ (\d+) R$/, ',$1')}`)]) as QpdfJson;
    for (const [key, { stream }] of Object.entries(found)) {
      const file = (stream as { datafile?: string } | undefined)?.datafile;
      if (!file) continue;
      streams.set(key.slice(4), qpdf.read(file));
      qpdf.remove(file);
    }
  }
  return { objects: new PdfObjects(json, streams), pages: json.pages.map((page) => page.object) };
}

/** Makes form answers and comments a part of the pages, and opens the result. Sticky notes stay notes. */
async function flatCopy(qpdf: Qpdf, path: string): Promise<PdfiumDoc> {
  const doc = await PdfiumDoc.open(qpdf.read(path), '');
  try {
    if (doc.drawComments()) qpdf.write(path, doc.copy());
  } finally {
    doc.close();
  }
  const objects = new PdfObjects(readJson(qpdf, path, ['--json-key=qpdf']), new Map());
  keepNotes(objects);
  const { last, objects: changes } = objects.changes(String);
  qpdf.write(FLAT, flattenMarks(qpdf, path, writeChange(qpdf, last, changes)));
  return PdfiumDoc.open(qpdf.read(FLAT), '');
}

function writeObjects(qpdf: Qpdf, path: string, objects: PdfObjects): Uint8Array<ArrayBuffer> {
  const { last, objects: changes, data } = objects.changes((ref) => `/new-${ref.split(' ')[0]}`);
  for (const [file, bytes] of data) qpdf.write(file, bytes);
  qpdf.run([path, `--update-from-json=${writeChange(qpdf, last, changes)}`, '--force-version=1.7', '--newline-before-endstream', '--object-streams=generate', OUT]);
  for (const [file] of data) qpdf.remove(file);
  return qpdf.read(OUT);
}

/** Replaces the content of some pages with a picture of it. The words stay in the page, but nobody sees them. */
async function drawPages(qpdf: Qpdf, path: string, doc: PdfiumDoc, numbers: number[]): Promise<void> {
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
    const picture = await pictures.embedJpg((await encodeJpeg(await doc.render(number, PICTURE_DPI / 72, 'comments'), QUALITY)).bytes);
    pictures.addPage([size.width, size.height]).drawImage(picture, { x: 0, y: 0, ...size });
    texts.push({ size, lines: hiddenLines(doc.text(number)) });
  }
  qpdf.write(BASE, layOver(qpdf, '/empty.pdf', await pictures.save(), numbers, false));
  const written = numbers.filter((_, i) => texts[i]!.lines.length);
  if (written.length) qpdf.write(BASE, layOver(qpdf, BASE, await textLayerPdf(texts.filter(({ lines }) => lines.length)), written, false));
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
        if (pictures.size) await drawPages(qpdf, FLAT, doc, [...pictures].sort((a, b) => a - b));
        const from = pictures.size ? BASE : FLAT;
        const { objects, pages } = readObjects(qpdf, from);
        const needs: ArchiveNeeds = { level, now, ...profiles, standard: await standardFonts(missingStandardFonts(objects)) };
        const { faults, droppedFiles } = toArchive(objects, pages, needs);
        const bad = faults.flatMap((fault, i) => (fault ? [i + 1] : []));
        const bytes = bad.length ? null : writeObjects(qpdf, from, objects);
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
