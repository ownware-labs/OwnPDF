import type { PdfObjects } from '../archive/objects.ts';
import { stampName } from './request.ts';

/** Takes the visible places with these ids off the pages. */
export function removeStamps(objects: PdfObjects, pages: string[], ids: string[]): void {
  const names = new Set(ids.map(stampName));
  for (const ref of pages) {
    const page = objects.dict(ref);
    const notes = objects.list(page?.['/Annots']);
    const kept = notes.filter((note) => !names.has(textOf(objects.get(objects.dict(note)?.['/NM']))));
    if (page && kept.length < notes.length) page['/Annots'] = kept;
  }
}

/** qpdf marks a text with "u:" in front. */
const textOf = (value: unknown): string => (typeof value === 'string' ? value.replace(/^u:/, '') : '');
