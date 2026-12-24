import { joined, plain, type Line, type Row } from './lines.ts';
import { MARKER } from './paragraphs.ts';
import { around, isWide, median, type Area } from './page.ts';

/** Cuts a page into parts in reading order: columns, tables without lines, and plain text. */

export interface Cell { row: number; col: number; rows: number; cols: number; lines: Line[] }
/** "xs" and "ys" are the edges of the columns and rows. */
export interface TableLines extends Area { xs: number[]; ys: number[]; rows: number; cells: Cell[] }
type Column = Pick<Area, 'x' | 'right'>;
export type Region = { kind: 'lines'; lines: Line[]; column: Column } | { kind: 'table'; table: TableLines };

type Gutter = [number, number];
const MIN_GUTTER = 0.3;
/** A table with more empty cells than this is a drawing, or text at different places. */
const LEAST_FULL = 0.5;
/** Text in columns has long lines that fill the column. Cells of a table do not. */
const PROSE = { rows: 3, letters: 18, fill: 0.7 };

const sizeOf = (rows: Row[]): number => median(rows.flatMap((row) => row.pieces.map((piece) => piece.size)));
const lengthOf = (line: Line): number => Array.from(plain(line.runs)).reduce((sum, char) => sum + (isWide(char) ? 2 : 1), 0);

/** "1." and its text often have a wide gap between them. They belong together. */
function withMarkers(row: Row): Row {
  const [first, second, ...rest] = row.pieces;
  if (!first || !second || rest.length || !MARKER.test(`${plain(first.runs)} x`) || plain(first.runs).trim().length > 6) return row;
  const runs = first.runs.map((run, i) => (i === first.runs.length - 1 ? { ...run, text: `${run.text} ` } : run));
  return { ...row, pieces: [{ ...joined([{ ...first, runs }, second]), runs: [...runs, ...second.runs], base: second.base }] };
}

/** Makes the gutter smaller where text reaches into it. Returns nothing when text crosses it. */
function squeeze([left, right]: Gutter, row: Row, least: number): Gutter | null {
  let [a, b] = [left, right];
  for (const piece of row.pieces) {
    if (piece.right <= a || piece.x >= b) continue;
    if (piece.x < left && piece.right > right) return null;
    // Text inside the gutter leaves the wider side of it.
    if (piece.x < left || (piece.right <= right && b - piece.right > piece.x - a)) a = Math.max(a, piece.right);
    else b = Math.min(b, piece.x);
  }
  return b - a >= least ? [a, b] : null;
}

interface Found { gutter: Gutter; from: number; to: number; score: number }

/** The gutter that divides the most rows, and how far up and down it goes. */
function bestGutter(rows: Row[], least: number): Found | null {
  let best: Found | null = null;
  for (const [at, row] of rows.entries()) {
    for (let i = 1; i < row.pieces.length; i += 1) {
      let gutter: Gutter = [row.pieces[i - 1]!.right, row.pieces[i]!.x];
      let [from, to] = [at, at];
      for (let next; from > 0 && (next = squeeze(gutter, rows[from - 1]!, least)); from -= 1) gutter = next;
      for (let next; to < rows.length - 1 && (next = squeeze(gutter, rows[to + 1]!, least)); to += 1) gutter = next;
      const part = rows.slice(from, to + 1);
      const [a] = gutter;
      const score = Math.min(part.filter((line) => line.pieces.some((piece) => piece.right <= a + 0.1)).length, part.filter((line) => line.pieces.some((piece) => piece.x > a)).length);
      if (score >= 2 && (!best || score > best.score)) best = { gutter, from, to, score };
    }
  }
  return best;
}

const onBoth = (row: Row, gutter: Gutter): boolean => row.pieces.some((piece) => piece.right <= gutter[0] + 0.1) && row.pieces.some((piece) => piece.x >= gutter[1] - 0.1);

/** Leaves out rows at both ends that only stand at one side, when a wide space divides them from the rest. */
function trimmed(rows: Row[], { gutter, from, to }: Found, size: number): [number, number] {
  const both = (row: Row) => onBoth(row, gutter);
  let [a, b] = [from, to];
  const near = median(rows.slice(from + 1, to + 1).map((row, i) => row.base - rows[from + i]!.base)) || size * 1.3;
  for (let i = from; i < to; i += 1) if (!rows.slice(from, i + 1).some(both) && rows[i + 1]!.base - rows[i]!.base > Math.max(1.45 * near, 1.8 * size)) a = i + 1;
  for (let i = to; i > a; i -= 1) if (!rows.slice(i, to + 1).some(both) && rows[i]!.base - rows[i - 1]!.base > Math.max(1.45 * near, 1.8 * size)) b = i - 1;
  return [a, b];
}

/** All gutters that every row of this part leaves free. */
function gutters(rows: Row[], least: number): Gutter[] {
  const pieces = rows.flatMap((row) => row.pieces).sort((a, b) => a.x - b.x);
  const out: Gutter[] = [];
  let edge = pieces[0]!.right;
  for (const piece of pieces) {
    if (piece.x - edge >= least) out.push([edge, piece.x]);
    edge = Math.max(edge, piece.right);
  }
  return out;
}

const side = (rows: Row[], from: number, to: number): Row[] =>
  rows.map((row) => ({ base: row.base, pieces: row.pieces.filter((piece) => piece.x >= from && piece.x < to) })).filter((row) => row.pieces.length > 0);

function isProse(rows: Row[]): boolean {
  const lines = rows.map((row) => joined(row.pieces));
  const width = Math.max(...lines.map((line) => line.right)) - Math.min(...lines.map((line) => line.x));
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  return rows.length >= PROSE.rows && mean(lines.map(lengthOf)) >= PROSE.letters && mean(lines.map((line) => (line.right - line.x) / width)) >= PROSE.fill;
}

/** Puts the wrapped lines of a cell back into one row of the table. */
function tableOf(rows: Row[], edges: number[], size: number): TableLines {
  const place = (piece: Line) => Math.max(0, edges.findLastIndex((edge) => piece.x >= edge - 0.1));
  const own = rows.map((row) => ({ base: row.base, cols: new Set(row.pieces.map(place)), pieces: row.pieces }));
  const firsts = own.filter((row) => row.cols.has(0));
  const airy = median(firsts.slice(1).map((row, i) => row.base - firsts[i]!.base)) > 1.5 * size;
  const cells = new Map<string, Cell>();
  let [at, filled] = [-1, 0];
  for (const [i, row] of own.entries()) {
    const near = i > 0 && row.base - own[i - 1]!.base <= 1.45 * size;
    if (!near || !(airy || (!row.cols.has(0) && row.cols.size < filled))) [at, filled] = [at + 1, row.cols.size];
    for (const col of row.cols) {
      const line = joined(row.pieces.filter((piece) => place(piece) === col));
      const cell = cells.get(`${at}:${col}`) ?? cells.set(`${at}:${col}`, { row: at, col, rows: 1, cols: 1, lines: [] }).get(`${at}:${col}`)!;
      cell.lines.push(line);
    }
  }
  const area = around(rows.flatMap((row) => row.pieces));
  const all = [...cells.values()];
  const tops = Array.from({ length: at + 1 }, (_, row) => Math.min(...all.filter((cell) => cell.row === row).map((cell) => cell.lines[0]!.y)));
  return { ...area, xs: [area.x, ...edges.slice(1), area.right], ys: [...tops, area.bottom], rows: at + 1, cells: all };
}

const extent = (rows: Row[]): Column => around(rows.flatMap((row) => row.pieces));
const text = (rows: Row[], column: Column): Region[] => (rows.length ? [{ kind: 'lines', lines: rows.map((row) => joined(row.pieces)), column }] : []);

/** A title above a table, or a note below it, is no row of the table. Wrapped lines of a cell stand close to the rest. */
function tableRows(rows: Row[], size: number): [number, number] {
  const alone = (row: Row) => row.pieces.length < 2;
  let [from, to] = [0, rows.length];
  while (from < to - 1 && alone(rows[from]!) && rows[from + 1]!.base - rows[from]!.base > 1.45 * size) from += 1;
  while (to > from + 1 && alone(rows[to - 1]!) && rows[to - 1]!.base - rows[to - 2]!.base > 1.45 * size) to -= 1;
  return [from, to];
}

/** Two parts beside each other. Each one is read on its own. */
const besides = (rows: Row[], edges: number[]): Region[] | null => {
  const sides = edges.map((edge, i) => side(rows, edge, edges[i + 1] ?? Infinity));
  return sides.some((part) => part.length < 2) ? null : sides.flatMap((part) => regions(part, extent(part)));
};

function inside(rows: Row[], least: number, size: number, main: Gutter, column: Column): Region[] | null {
  // The edge of a column is in its gutter, so a number that is set to the right stays in its own column.
  const edgesOf = (part: Row[]) => [-Infinity, ...gutters(part, least).map(([a, b]) => (a + b) / 2)];
  const edges = edgesOf(rows);
  if (edges.length < 2) return null;
  const sides = edges.map((edge, i) => side(rows, edge, edges[i + 1] ?? Infinity));
  const many = rows.filter((row) => sides.filter((part) => part.some((other) => other.base === row.base)).length >= 2).length;
  const level = many / Math.min(...sides.map((part) => part.length));
  if (level < 0.6 || sides.every(isProse)) return besides(rows, edges);
  // A heading ends the table above it.
  const heading = rows.findIndex((row) => row.pieces.length === 1 && row.pieces[0]!.size > 1.12 * size);
  if (heading >= 0) return [...regions(rows.slice(0, heading), column), ...text([rows[heading]!], column), ...regions(rows.slice(heading + 1), column)];
  const [from, to] = tableRows(rows, size);
  const table = tableOf(rows.slice(from, to), edgesOf(rows.slice(from, to)), size);
  if (table.cells.length < LEAST_FULL * table.rows * (table.xs.length - 1)) return besides(rows, [-Infinity, (main[0] + main[1]) / 2]);
  return many >= (sides.length > 2 ? 2 : 3) ? [...text(rows.slice(0, from), column), { kind: 'table', table }, ...text(rows.slice(to), column)] : null;
}

function regions(rows: Row[], column: Column): Region[] {
  if (rows.length < 2) return text(rows, column);
  const size = sizeOf(rows);
  const found = bestGutter(rows, MIN_GUTTER * size);
  if (!found) return text(rows, column);
  const [from, to] = trimmed(rows, found, size);
  const middle = inside(rows.slice(from, to + 1), MIN_GUTTER * size, size, found.gutter, column);
  if (!middle) return text(rows, column);
  return [...regions(rows.slice(0, from), column), ...middle, ...regions(rows.slice(to + 1), column)];
}

/** "column" is the part of the page that text uses. */
export const regionsOf = (rows: Row[], column: Column = extent(rows)): Region[] => regions(rows.map(withMarkers), column);
