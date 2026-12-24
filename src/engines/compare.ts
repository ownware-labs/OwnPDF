import { compareWords, type Comparison } from '../core/compare/comparison.ts';
import { differentAreas, onPage } from '../core/compare/look.ts';
import type { PdfiumDoc } from './pdfium.ts';
import type { DifferentAreas } from './protocol.ts';

/** Compares two open files for the screen. */

/** Pixels for one point, and the longest side of a picture. */
const SHARP = 1.5;
const LONGEST = 2200;

const textOf = (doc: PdfiumDoc) => Array.from({ length: doc.pageCount }, (_, i) => doc.text(i + 1));

export const compareText = (old: PdfiumDoc, now: PdfiumDoc): Comparison => compareWords(textOf(old), textOf(now));

/** The places where two pages look different. */
export async function comparePictures(old: PdfiumDoc, oldPage: number, now: PdfiumDoc, newPage: number): Promise<DifferentAreas> {
  const [a, b] = [old.pageSize(oldPage), now.pageSize(newPage)];
  const scale = Math.min(SHARP, LONGEST / Math.max(a.width, a.height, b.width, b.height));
  const areas = differentAreas(await old.render(oldPage, scale), await now.render(newPage, scale), scale);
  return { old: onPage(areas, a), new: onPage(areas, b) };
}
