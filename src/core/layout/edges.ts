import { plain, type Row } from './lines.ts';
import { median, type Area, type PageText } from './page.ts';

/** Finds what comes back at the edge of the pages: titles, page numbers and logos. */

const EDGE = 0.13;
/** Words that are this much larger than the text are a title, such as "Chapter 3". A number in it does not make it a page number. */
const TITLE = 1.6;
const usualSize = (pages: PageRows[]): number => median(pages.flatMap(({ rows }) => rows.flatMap((row) => row.pieces.map((piece) => piece.size))));
/** The text of a row in every form that can come back on another page: each number stays the same, counts the pages, or is the number of all pages. */
function forms(row: Row, page: number, all: number): string[] {
  const parts = row.pieces.map((piece) => plain(piece.runs)).join(' ').replaceAll(/\s+/g, ' ').split(/(\d+)/);
  let out = [''];
  for (const [i, part] of parts.entries()) out = i % 2 && i < 8 ? out.flatMap((form) => [form + part, `${form}#${Number(part) - page}`, ...(Number(part) === all ? [`${form}#all`] : [])]) : out.map((form) => form + part);
  return out;
}

/** The repeated rows that stand at the edge, with a clear gap to the text. A line of the text can come back at the same place too. */
function outermost(rows: Row[], isRepeated: (row: Row) => boolean): Row[] {
  const count = rows.findIndex((row) => !isRepeated(row));
  if (count < 1) return count ? rows : [];
  const [last, next] = [rows[count - 1]!, rows[count]!];
  const size = Math.max(...next.pieces.map((piece) => piece.size));
  const usual = median(rows.slice(1).map((row, i) => Math.abs(row.base - rows[i]!.base)));
  return Math.abs(next.base - last.base) > Math.max(1.6 * size, 1.1 * Math.min(usual, 2.2 * size)) ? rows.slice(0, count) : [];
}

/** Books put a different line on left and right pages. */
const mostPages = (count: number): number => Math.max(2, Math.ceil(count * (count > 5 ? 0.4 : 0.6)));

export const placeKey = (area: Area): string => [area.x, area.y, area.right, area.bottom].map(Math.round).join(' ');
/** A picture at the edge that comes back at the same place, such as a logo. */
export function repeatedPlaces(pages: PageText[]): Set<string> {
  const counts = new Map<string, number>();
  for (const { height, pictures } of pages) for (const key of new Set(pictures.filter(({ y, bottom }) => bottom < EDGE * height || y > (1 - EDGE) * height).map(placeKey))) counts.set(key, (counts.get(key) ?? 0) + 1);
  return new Set([...counts].flatMap(([key, count]) => (count >= mostPages(pages.length) ? [key] : [])));
}

interface PageRows { height: number; rows: Row[] }
/** The names of a row at the edge, one for each form. Rows with the same name stand at the same height. */
function names(row: Row, page: number, all: number, height: number, usual: number): string[] {
  if (row.base > EDGE * height && row.base < (1 - EDGE) * height) return [];
  const place = Math.round((row.base > height / 2 ? height - row.base : row.base) / 4);
  const isTitle = row.pieces.some((piece) => piece.size > TITLE * usual && /\p{L}/u.test(plain(piece.runs)));
  const found = forms(row, page, all);
  return (isTitle ? found.slice(0, 1) : found).map((form) => `${form}|${place}`);
}

/** The names of rows at the top or bottom edge that come back on most pages: page numbers, titles, dates. */
export function edgeNames(pages: PageRows[]): Set<string> {
  const counts = new Map<string, number>();
  const usual = usualSize(pages);
  for (const [i, { height, rows }] of pages.entries()) for (const row of rows) for (const name of names(row, i, pages.length, height, usual)) counts.set(name, (counts.get(name) ?? 0) + 1);
  return new Set(pages.length < 2 ? [] : [...counts].flatMap(([name, count]) => (count >= mostPages(pages.length) ? [name] : [])));
}

/** The rows with one of these names that stand outside the text. A file with nothing else keeps them, because they are its text. */
export function edgesOf(pages: PageRows[], known: ReadonlySet<string>): Set<Row> {
  const usual = usualSize(pages);
  const found = new Set(pages.flatMap(({ height, rows }, i) => {
    const out = new Set(rows.filter((row) => names(row, i, pages.length, height, usual).some((name) => known.has(name))));
    const top = rows.filter((row) => row.base <= height / 2 || !out.has(row));
    const bottom = rows.filter((row) => row.base > height / 2 || !out.has(row)).reverse();
    return [...outermost(top, (row) => out.has(row)), ...outermost(bottom, (row) => out.has(row))];
  }));
  return pages.every(({ rows }) => rows.every((row) => found.has(row))) ? new Set() : found;
}
