import { keepNotes } from '../core/archive/clean.ts';
import { PdfObjects, type Dict } from '../core/archive/objects.ts';
import type { QpdfJson } from '../core/qpdfArgs.ts';
import { flattenMarks } from './flatten.ts';
import { readJson, writeChange } from './pageObjects.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { Qpdf } from './qpdf.ts';
import { OUT } from './sources.ts';

/** Gives all objects of a file to a rule that changes them, and writes the result. */

export const FLAT = '/flat.pdf';

/** Pictures stay packed. Everything else is needed to judge the file. */
const isNeeded = (dict: Dict): boolean => (dict['/Subtype'] === '/Image' ? JSON.stringify(dict['/Filter'] ?? '').includes('/JPXDecode') : dict['/Type'] !== '/EmbeddedFile');

export function readObjects(qpdf: Qpdf, path: string): { objects: PdfObjects; pages: string[] } {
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
export async function flatCopy(qpdf: Qpdf, path: string): Promise<PdfiumDoc> {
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

/** Writes the changed objects. "more" are arguments for qpdf. */
export function writeObjects(qpdf: Qpdf, path: string, objects: PdfObjects, more: string[] = []): Uint8Array<ArrayBuffer> {
  const { last, objects: changes, data } = objects.changes((ref) => `/new-${ref.split(' ')[0]}`);
  for (const [file, bytes] of data) qpdf.write(file, bytes);
  qpdf.run([path, `--update-from-json=${writeChange(qpdf, last, changes)}`, '--object-streams=generate', ...more, OUT]);
  for (const [file] of data) qpdf.remove(file);
  return qpdf.read(OUT);
}
