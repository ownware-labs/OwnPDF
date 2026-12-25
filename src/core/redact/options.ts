import { areaMark, newEditState, type EditState } from '../editing.ts';
import { Problem } from '../errors.ts';
import type { Area, Letter } from '../layout/page.ts';
import { addMarks, type Mark, type NewMark } from '../marks.ts';
import { pdfName, type PlanInput } from '../tool.ts';
import type { PageAreas, PageFacts, Plan } from '../types.ts';
import { findOn, newAreas, wordsBetween, type Ask } from './search.ts';

/** The state of the redaction editor: the marked places, and a search that waits for the letters of the pages. */

export interface Found { places: number; pages: number; known: number; /** Pages without any letters. */ blind: number }
export interface RedactOptions extends EditState {
  find: string;
  whole: boolean;
  /** The editor does this search and then clears it. */
  ask: Ask | null;
  found: Found | null;
  color: string;
  keepBookmarks: boolean;
}
export const newRedactOptions = (): RedactOptions => ({ ...newEditState('words'), find: '', whole: false, ask: null, found: null, color: '#000000', keepBookmarks: false });

const boxOf = ({ x, y, right, bottom }: Area) => ({ x, y, width: right - x, height: bottom - y });
const areaOf = ({ x, y, width, height }: Mark): Area => ({ x, y, right: x + width, bottom: y + height });
const areasOn = (marks: Mark[], page: number): Area[] => marks.filter((mark) => mark.page === page).map(areaOf);
const onPage = ({ x, y, right, bottom }: Area, { width, height }: PageFacts): Area[] => {
  const part = { x: Math.max(0, x), y: Math.max(0, y), right: Math.min(width, right), bottom: Math.min(height, bottom) };
  return part.x < part.right && part.y < part.bottom ? [part] : [];
};

/** The marks for a drag over text. A page without letters, such as a scan, gets a plain area. */
export function wordMarks(page: number, facts: PageFacts, letters: Letter[], from: readonly [number, number], to: readonly [number, number]): NewMark[] {
  const areas = wordsBetween(letters, from, to) ?? [{ x: Math.min(from[0], to[0]), y: Math.min(from[1], to[1]), right: Math.max(from[0], to[0]), bottom: Math.max(from[1], to[1]) }].filter(({ x, y, right, bottom }) => right - x > 3 && bottom - y > 3);
  return areas.flatMap((area) => onPage(area, facts)).map((area) => areaMark(page, boxOf(area)));
}

/** What a search finds on one page. Null: the page has no letters. */
export type PageFinds = Area[][] | null;
export const searchPage = (letters: Letter[], ask: Ask): PageFinds => (letters.some(({ text }) => text.trim()) ? findOn(letters, ask) : null);

/** Marks all places that a search found. */
export function markFound(options: RedactOptions, finds: PageFinds[], facts: PageFacts[]): Pick<RedactOptions, 'drawing' | 'found' | 'ask'> {
  const found: Found = { places: 0, pages: 0, known: 0, blind: finds.filter((find) => !find).length };
  const added = finds.flatMap((find, i) => {
    const known = areasOn(options.drawing.marks, i + 1);
    const places = (find ?? []).map((areas) => newAreas(areas.flatMap((area) => onPage(area, facts[i]!)), known));
    const fresh = places.filter((areas) => areas.length);
    found.places += fresh.length;
    found.known += places.length - fresh.length;
    if (fresh.length) found.pages += 1;
    return fresh.flat().map((area) => areaMark(i + 1, boxOf(area)));
  });
  return { ask: null, found, drawing: added.length ? { ...addMarks(options.drawing, added), selected: null } : options.drawing };
}

export const markPage = (options: RedactOptions, facts: PageFacts): Pick<RedactOptions, 'drawing'> => ({ drawing: addMarks(options.drawing, [areaMark(options.page, { x: 0, y: 0, ...facts })]) });

export function planRedact({ options, ...input }: PlanInput<RedactOptions>): Plan {
  const { drawing: { marks }, color, keepBookmarks } = options;
  if (!marks.length) throw new Problem('nothing-marked');
  const pages: PageAreas[] = [...new Set(marks.map((mark) => mark.page))].sort((a, b) => a - b).map((page) => ({ page, areas: areasOn(marks, page) }));
  return { kind: 'redact', archive: '', color, keepBookmarks, outputs: [{ fileId: input.docs[0]!.id, name: pdfName(input), pages }] };
}
