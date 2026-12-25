import { addRun, plain, type Line, type Run } from './lines.ts';
import { around, isWide, median, type Area } from './page.ts';

/** Puts the lines of a column together into paragraphs. */

export interface Marker { ordered: boolean; text: string }
export interface Paragraph extends Area {
  runs: Run[]; lines: number; size: number; align: 'left' | 'center' | 'right';
  /** The distance from the edge of the column, and how much more the first line is moved. */
  inset: number; first: number;
  /** From one line to the next, or 0 for a single line. */
  step: number;
  /** The right side of its column. */
  end: number;
  /** The sign or number of a list item. It is not in the runs. */
  marker: Marker | null;
  /** How deep the list item is, starting at 0. */
  depth: number;
  /** 0 for normal text, 1 for the highest heading. */
  heading: number;
  /** The lines that it is made of. */
  source: Line[];
}

export const BULLET = /^([•◦▪‣●○■□–—*·➢➤✓✔-])\s+(?=\S)/;
const NUMBER = /^(\(?(?:\d{1,3}|[a-zA-Z]|[ivxIVX]{1,4})[.)])\s+(?=\S)/;
export const MARKER = new RegExp(`${BULLET.source}|${NUMBER.source}`);

const mostOf = <T>(runs: Run[], value: (run: Run) => T): T => {
  const sums = new Map<T, number>();
  for (const run of runs) sums.set(value(run), (sums.get(value(run)) ?? 0) + run.text.length);
  return [...sums].sort((a, b) => b[1] - a[1])[0]![0];
};
export const isBold = (runs: Run[]): boolean => runs.every((run) => run.style.bold || !run.text.trim());
const middle = (area: Pick<Area, 'x' | 'right'>): number => (area.x + area.right) / 2;
const firstWord = (line: Line): number => {
  const text = plain(line.runs);
  const word = isWide(text) ? 1 : (/^\S+/.exec(text)?.[0].length ?? 1);
  return ((line.right - line.x) * word) / Math.max(1, text.length);
};

/** True when a new paragraph starts at this line. */
function starts(line: Line, before: Line, column: Area, usual: number, first: Line): boolean {
  const { size } = before;
  const step = line.base - before.base;
  if (Math.abs(line.size - size) > 0.08 * size) return true;
  if (step < 0.3 * size || step > Math.max(1.25 * usual, usual + 0.3 * size)) return true;
  if (MARKER.test(plain(line.runs))) return true;
  if (isBold(line.runs) !== isBold(before.runs) && (isBold(before.runs) || isBold(line.runs)) && before.right < column.right - 2 * size) return true;
  const centred = Math.abs(middle(line) - middle(before)) < 0.3 * size && line.x > column.x + size;
  if (centred) return false;
  // The first line of the next paragraph is often moved to the right. In a list the text below the sign is.
  if (line.x > before.x + 0.8 * size && !(before === first && MARKER.test(plain(before.runs)))) return true;
  if (before !== first && line.x < before.x - 0.8 * size) return true;
  // The next word would fit on the line before, so somebody ended that line on purpose.
  return before.right + firstWord(line) + size < column.right;
}

/** Adds the next line. A word that was divided at the end of the line becomes whole again. */
export function append(runs: Run[], next: Run[]): void {
  const last = runs.at(-1)!;
  const [end, start] = [last.text, next[0]!.text];
  if (/\u00ad$/.test(end) || (/\p{L}[-‐]$/u.test(end) && /^\p{Ll}/u.test(start))) runs[runs.length - 1] = { ...last, text: end.slice(0, -1) };
  else if (!(isWide(end.slice(-1)) && isWide(start)) && !/\s$/.test(end)) runs[runs.length - 1] = { ...last, text: `${end} ` };
  for (const run of next) addRun(runs, run);
}

function withoutMarker(runs: Run[]): { marker: Marker | null; runs: Run[] } {
  const found = MARKER.exec(plain(runs));
  if (!found) return { marker: null, runs };
  let left = found[0].length;
  const rest = runs.flatMap((run) => {
    const text = run.text.slice(left);
    left = Math.max(0, left - run.text.length);
    return text ? [{ ...run, text }] : [];
  });
  return { marker: { ordered: found[1] === undefined, text: found[1] ?? found[2]! }, runs: rest };
}

function build(lines: Line[], column: Pick<Area, 'x' | 'right'>): Paragraph {
  const all: Run[] = [];
  for (const line of lines) {
    if (all.length) append(all, line.runs);
    else all.push(...line.runs.map((run) => ({ ...run })));
  }
  const area = around(lines);
  const size = mostOf(all, (run) => run.style.size);
  const [width, free] = [column.right - column.x, 1.5 * size];
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
  // One line alone tells only where it stands in its column.
  const centred = area.x > column.x + free && area.right < column.right - free && Math.abs(middle(area) - middle(column)) < 0.02 * width && spread(lines.map(middle)) < size;
  const right = area.x > column.x + 0.3 * width && Math.abs(area.right - column.right) < size && spread(lines.map((line) => line.right)) < size;
  const { marker, runs } = withoutMarker(all);
  const rest = lines.length > 1 ? Math.min(...lines.slice(1).map((line) => line.x)) : area.x;
  return {
    ...area, runs, lines: lines.length, size, align: centred ? 'center' : right ? 'right' : 'left', marker, depth: 0, heading: 0, source: lines, end: column.right,
    inset: rest - column.x, first: lines[0]!.x - rest, step: median(lines.slice(1).map((line, i) => line.base - lines[i]!.base)),
  };
}

/** Finds how deep each list item is from the place of its sign. */
function setDepths(paragraphs: Paragraph[]): void {
  let open: number[] = [];
  for (const item of paragraphs) {
    if (!item.marker) {
      open = [];
      continue;
    }
    open = open.filter((x) => x < item.x - 0.5 * item.size);
    item.depth = Math.min(open.length, 8);
    open.push(item.x);
  }
}

/** "column" is the place that the text could use. The lines themselves can be shorter. */
export function paragraphsOf(lines: Line[], column: Pick<Area, 'x' | 'right'>): Paragraph[] {
  if (!lines.length) return [];
  const block = around(lines);
  const steps = lines.slice(1).flatMap((line, i) => (Math.abs(line.size - lines[i]!.size) < 0.08 * line.size && line.base - lines[i]!.base < 2.2 * line.size ? [(line.base - lines[i]!.base) / line.size] : []));
  // The usual distance is the small one: between paragraphs it can only be larger.
  const usual = steps.length ? Math.min(median(steps), 2) : 1.3;
  const groups: Line[][] = [];
  for (const [i, line] of lines.entries()) {
    const group = groups.at(-1);
    if (!group || starts(line, lines[i - 1]!, block, usual * line.size, group[0]!)) groups.push([line]);
    else group.push(line);
  }
  const out = groups.map((group) => build(group, column));
  setDepths(out);
  return out;
}
