import type { PageFacts } from '../geometry.ts';
import { isWide, type Area } from '../layout/page.ts';
import { LINE_HEIGHT, fitText, textWidth, type Mark, type NewMark } from '../marks.ts';
import { formatPages } from '../ranges.ts';
import type { Change, Comparison, Spot } from './comparison.ts';
import type { Pair } from './pairs.ts';

/** Lays out the report: first the list of all changes, then the pages of both files side by side with a mark at each change. */

export const CHANGE_COLORS: Record<Change['kind'], { fill: string; line: string }> = {
  added: { fill: '#b5ebc3', line: '#12703a' }, removed: { fill: '#ffc4be', line: '#b3261e' }, changed: { fill: '#ffe08a', line: '#8a5a00' },
};

export interface ReportWords {
  title: string; old: string; new: string; noPage: string; count: (count: number) => string; kinds: Record<Change['kind'], string>; looks: string; page: (pages: string) => string;
}
export interface ReportFile { name: string; pages: PageFacts[] }
/** One wide page of the report. "x" is the place of the new page. Both pages start at "y". */
export interface Sheet { pair: Pair; width: number; height: number; x: number; y: number; old: PageFacts | null; new: PageFacts | null }
/** The report starts with "lists" pages of text. The sheets follow. */
export interface Report { lists: number; sheets: Sheet[]; marks: Mark[] }

export const LIST_PAGE: PageFacts = { width: 595, height: 842 };
const EDGE = 48;
const MARGIN = 16;
const HEAD = 34;
const INK = '#14261f';
const SOFT = '#4a5f57';
/** The list shows the start of a long change. The pages show all of it. */
const MOST_LINES = 6;

type Look = { size: number; bold?: boolean; color?: string };
const written = (page: number, x: number, y: number, text: string, { size, bold = false, color = INK }: Look): NewMark =>
  fitText({ kind: 'text', page, x, y, width: 0, height: 0, text, font: 'sans', bold, size, color, opacity: 1, angle: 0, align: 'left' });

/** Breaks a text into lines of this width. Chinese text can break after every letter. */
export function wrap(text: string, size: number, width: number): string[] {
  const wide = (value: string) => textWidth({ text: value, font: 'sans', bold: false, size });
  const parts = Array.from(text).reduce<string[]>((list, letter) => {
    const last = list.at(-1);
    if (last === undefined || last.endsWith(' ') || isWide(letter) || isWide(last.slice(-1)) || wide(last + letter) > width) list.push(letter);
    else list[list.length - 1] = last + letter;
    return list;
  }, []);
  const lines: string[] = [];
  for (const part of parts) {
    const last = lines.at(-1);
    if (last !== undefined && wide((last + part).trimEnd()) <= width) lines[lines.length - 1] = last + part;
    else lines.push(part);
  }
  return lines.map((line) => line.trimEnd());
}

const short = (lines: string[]): string[] => (lines.length > MOST_LINES ? [...lines.slice(0, MOST_LINES - 1), `${lines[MOST_LINES - 1]!.slice(0, 40)} ...`] : lines);

const pagesText = (spots: Spot[]): string => formatPages([...new Set(spots.map((spot) => spot.page))].sort((a, b) => a - b));

/** Where a change is: on the pages of the new file, or of the old one when the new file does not have it. */
export const placeText = (change: Change, words: Pick<ReportWords, 'old' | 'page'>): string =>
  change.kind === 'removed' ? `${words.page(pagesText(change.old.spots))} (${words.old})` : words.page(pagesText(change.new.spots));

function listMarks(changes: Change[], files: { old: ReportFile; new: ReportFile }, words: ReportWords): { pages: number; marks: NewMark[] } {
  const marks: NewMark[] = [];
  let [page, y] = [1, EDGE];
  const room = LIST_PAGE.width - 2 * EDGE;
  const add = (lines: string[], look: Look, indent = 0, after = 0) => {
    for (const line of lines) {
      if (y + look.size * LINE_HEIGHT > LIST_PAGE.height - EDGE) [page, y] = [page + 1, EDGE];
      marks.push(written(page, EDGE + indent, y, line, look));
      y += look.size * LINE_HEIGHT;
    }
    y += after;
  };
  add([words.title], { size: 22, bold: true }, 0, 8);
  add(wrap(`${words.old}: ${files.old.name}`, 11, room), { size: 11 });
  add(wrap(`${words.new}: ${files.new.name}`, 11, room), { size: 11 }, 0, 8);
  add([words.count(changes.length)], { size: 11, bold: true }, 0, 14);
  for (const change of changes) {
    // The head of an entry stays with its first line.
    if (y > LIST_PAGE.height - EDGE - 44) [page, y] = [page + 1, EDGE];
    const kind = change.old.text || change.new.text ? words.kinds[change.kind] : change.kind === 'changed' ? words.looks : words.kinds[change.kind];
    add([`${change.id}. ${kind}, ${placeText(change, words)}`], { size: 10, bold: true, color: CHANGE_COLORS[change.kind].line }, 0, 2);
    if (change.old.text) add(short(wrap(`${words.old}: ${change.old.text}`, 10, room - 18)), { size: 10, color: change.kind === 'changed' ? SOFT : INK }, 18);
    if (change.new.text) add(short(wrap(`${words.new}: ${change.new.text}`, 10, room - 18)), { size: 10 }, 18);
    y += 9;
  }
  return { pages: page, marks };
}

/** A place without width becomes a thin line, so that the eye finds it. */
export const THIN = 1.6;
export const seenArea = (area: Area): Area => (area.right - area.x >= THIN ? area : { ...area, x: area.x - THIN / 2, right: area.x + THIN / 2 });

function changeMarks(page: number, change: Change, side: 'old' | 'new', spot: Spot, x: number, y: number): NewMark[] {
  const { fill, line } = CHANGE_COLORS[change.kind];
  const pictured = !change.old.text && !change.new.text;
  const marks = spot.areas.map((area): NewMark => {
    const own = seenArea(area);
    const box = { page, x: x + own.x, y: y + own.y, width: own.right - own.x, height: own.bottom - own.y, from: [0, 0] as const, to: [1, 1] as const, opacity: 1 };
    if (pictured) return { ...box, kind: 'shape', shape: 'rect', color: line, line: 1.5, fill: null };
    return { ...box, kind: 'shape', shape: 'highlight', color: change[side].text ? fill : line, line: 0, fill: null };
  });
  const [first] = spot.areas;
  return first ? [...marks, written(page, x + Math.max(0, first.x - 1), y + Math.max(0, first.y - 8), `${change.id}`, { size: 7, bold: true, color: line })] : marks;
}

const spotOn = (change: Change, side: 'old' | 'new', page: number | null): Spot[] => change[side].spots.filter((spot) => spot.page === page);

export function reportOf({ pairs, changes }: Comparison, files: { old: ReportFile; new: ReportFile }, words: ReportWords, every: boolean): Report {
  const list = listMarks(changes, files, words);
  const wanted = pairs.filter((pair) => every || changes.some((change) => spotOn(change, 'old', pair.old).length || spotOn(change, 'new', pair.new).length));
  const marks = [...list.marks];
  const sheets = wanted.map((pair, i): Sheet => {
    const page = list.pages + i + 1;
    const sides = { old: pair.old === null ? null : files.old.pages[pair.old - 1]!, new: pair.new === null ? null : files.new.pages[pair.new - 1]! };
    const [left, right] = [sides.old ?? sides.new!, sides.new ?? sides.old!];
    const sheet: Sheet = { pair, ...sides, x: 2 * MARGIN + left.width, y: HEAD, width: 3 * MARGIN + left.width + right.width, height: HEAD + MARGIN + Math.max(left.height, right.height) };
    for (const [side, x, size] of [['old', MARGIN, left], ['new', sheet.x, right]] as const) {
      const number = pair[side];
      const title = wrap(number === null ? `${words[side]}: ${words.noPage}` : `${words[side]}, ${words.page(`${number}`)}: ${files[side].name}`, 9, size.width)[0]!;
      marks.push(written(page, x, 12, title, { size: 9, bold: true }));
      marks.push({ kind: 'shape', shape: 'rect', page, x, y: HEAD, width: size.width, height: size.height, from: [0, 0], to: [1, 1], opacity: 1, color: '#9db0a8', line: 0.5, fill: null });
      for (const change of changes) for (const spot of spotOn(change, side, number)) marks.push(...changeMarks(page, change, side, spot, x, HEAD));
    }
    return sheet;
  });
  return { lists: list.pages, sheets, marks: marks.map((mark, i) => ({ ...mark, id: `m${i + 1}` }) as Mark) };
}
