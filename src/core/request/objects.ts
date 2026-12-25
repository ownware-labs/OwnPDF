import type { PdfObjects } from '../archive/objects.ts';
import { stampName } from './request.ts';

/** Takes the traces of a request out of a PDF. */

/** Takes the visible places with these ids off the pages. */
export function removeStamps(objects: PdfObjects, pages: string[], ids: string[]): void {
  const names = new Set(ids.map(stampName));
  for (const ref of pages) {
    const page = objects.dict(ref);
    const notes = objects.list(page?.['/Annots']);
    const kept = notes.filter((note) => !names.has(textOf(objects.get(objects.dict(note)?.['/NM']))));
    if (!page || kept.length === notes.length) continue;
    if (kept.length) page['/Annots'] = kept;
    else delete page['/Annots'];
  }
}

/** qpdf marks a text with "u:" in front. */
const textOf = (value: unknown): string => (typeof value === 'string' ? value.replace(/^u:/, '') : '');

const rootOf = (objects: PdfObjects) => objects.dict(objects.trailer['/Root']);

/** qpdf lets a file open with the list of attached files, unless the file says how it opens. The people came for the pages. */
export function keepStartView(objects: PdfObjects): void {
  const root = rootOf(objects);
  if (root) root['/PageMode'] ??= '/UseNone';
}

/** After the last attached file is gone, an empty list of files stays behind. */
export function dropEmptyFileList(objects: PdfObjects): void {
  const root = rootOf(objects);
  const names = objects.dict(root?.['/Names']);
  const files = objects.dict(names?.['/EmbeddedFiles']);
  if (!root || !names || !files || objects.list(files['/Names']).length || objects.list(files['/Kids']).length) return;
  delete names['/EmbeddedFiles'];
  if (!Object.keys(names).length) delete root['/Names'];
}
