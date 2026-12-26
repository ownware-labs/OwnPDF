import { holds } from '../content/areas.ts';
import { clean, rowsOf, type Line } from '../layout/lines.ts';
import { around, isWide, type Area, type Letter } from '../layout/page.ts';
import { isPress } from '../pointing.ts';
import { letterArea } from './touch.ts';

/** Finds text on a page and gives the areas to remove. */

/** What to look for. "whole": only whole words. */
export type Ask = { kind: 'text'; text: string; whole: boolean } | { kind: 'email' | 'number' | 'link' };

const PATTERNS = {
  email: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu,
  /** Seven digits or more, with single spaces and signs between them: phone, identity card, account. */
  number: /(?<![\p{L}\p{N}]|\d[.,])[+(]{0,2}\d(?:[ ()./-]{0,2}\d){6,}(?![\p{L}\p{N}]|[.,]\d)/gu,
  link: /(?:https?:\/\/|www\.)\S+/giu,
};
const DATE = /^(?:\d{4}[-/. ]\d{1,2}[-/. ]\d{1,2}|\d{1,2}[-/. ]\d{1,2}[-/. ]\d{4})$/;

const plain = (text: string): string => clean(text).normalize('NFKC').toLowerCase();
const inWord = (letter: string | undefined): boolean => letter !== undefined && /[\p{L}\p{N}]/u.test(letter) && !isWide(letter);

/** Null: there is nothing to look for. A word can be cut at the end of a line, and a space can be the end of a line. */
function patternOf(ask: Ask): RegExp | null {
  if (ask.kind !== 'text') return new RegExp(PATTERNS[ask.kind]);
  const letters = Array.from(plain(ask.text).trim());
  if (!letters.length) return null;
  const parts = letters.map((letter, i) => {
    if (!letter.trim()) return letters[i - 1]?.trim() ? '\\s+' : '';
    const own = /[\p{L}\p{N}]/u.test(letter) ? letter : letter === '-' ? '-\\s?' : `\\${letter}`;
    return inWord(letter) && inWord(letters[i + 1]) ? `${own}(?:-\\n)?` : isWide(letter) ? `${own}\\n?` : own;
  });
  // The end of the text never needs the end of a line.
  parts[parts.length - 1] = parts.at(-1)!.replace(/\\n\?$|\\s\?$/, '');
  const edge = (letter: string | undefined, rule: string) => (ask.whole && inWord(letter) ? rule : '');
  return new RegExp(`${edge(letters[0], '(?<![\\p{L}\\p{N}])')}${parts.join('')}${edge(letters.at(-1), '(?![\\p{L}\\p{N}])')}`, 'gu');
}

/** Turned text is read as if it were level. "source" gives the real letter back. */
function leveled(letters: Letter[]): { rows: Line[]; source: Map<Letter, Letter> } {
  const source = new Map<Letter, Letter>();
  const byAngle = new Map<number, Letter[]>();
  for (const letter of letters) {
    const angle = letter.angle * (Math.PI / 180);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const x = letter.x * cos - letter.base * sin;
    const level = letter.angle ? { ...letter, x, right: x + letter.right - letter.x, base: letter.x * sin + letter.base * cos } : letter;
    source.set(level, letter);
    byAngle.set(letter.angle, [...(byAngle.get(letter.angle) ?? []), level]);
  }
  return { source, rows: [...byAngle.values()].flatMap((group) => rowsOf(group, []).flatMap((row) => row.pieces)) };
}

/** Lines that stand below each other, so that a text can go on in the next line. */
function columns(lines: Line[]): Line[][] {
  const free = [...lines].sort((a, b) => a.base - b.base || a.x - b.x);
  const out: Line[][] = [];
  for (const line of free) {
    const above = out.filter((column) => {
      const last = column.at(-1)!;
      const gap = line.base - last.base;
      return gap > 0.5 * line.size && gap < 2.2 * Math.max(line.size, last.size) && line.x < last.right && last.x < line.right;
    }).sort((a, b) => Math.abs(a.at(-1)!.x - line.x) - Math.abs(b.at(-1)!.x - line.x))[0];
    if (above) above.push(line);
    else out.push([line]);
  }
  return out;
}

/** The area of letters that follow each other on one line. It does not reach into the letters beside them. */
export function areaOf(letters: Letter[], from: number, to: number): Area {
  const area = around(letters.slice(from, to + 1).map(letterArea));
  const [before, after] = [letters[from - 1], letters[to + 1]];
  if (letters[from]!.angle) return area;
  return { ...area, x: Math.min(Math.max(area.x, before?.right ?? -Infinity), area.right), right: Math.max(Math.min(area.right, after?.x ?? Infinity), area.x) };
}

/** One list of areas for each place where the text stands. A text on two lines has two areas. */
export function findOn(letters: Letter[], ask: Ask): Area[][] {
  const pattern = patternOf(ask);
  if (!pattern) return [];
  const { rows, source } = leveled(letters);
  return columns(rows).flatMap((lines) => {
    let text = '';
    const at: ({ line: number; letter: number } | null)[] = [];
    const add = (part: string, place: (typeof at)[number]) => {
      text += part;
      for (let i = 0; i < part.length; i += 1) at.push(place);
    };
    const own = lines.map((line) => line.words.flatMap((word) => word.letters));
    lines.forEach((line, l) => {
      if (l) add('\n', null);
      let n = 0;
      line.words.forEach((word, w) => {
        if (w && word.spaced) add(' ', null);
        for (const letter of word.letters) add(plain(letter.text), { line: l, letter: n++ });
      });
    });
    return [...text.matchAll(pattern)].flatMap((match) => {
      if (ask.kind === 'number' && DATE.test(match[0])) return [];
      const places = at.slice(match.index, match.index + match[0].length).filter((place) => place !== null);
      const found = new Map<number, number[]>();
      for (const { line, letter } of places) found.set(line, [...(found.get(line) ?? []), letter]);
      return [[...found].map(([line, numbers]) => areaOf(own[line]!.map((letter) => source.get(letter)!), Math.min(...numbers), Math.max(...numbers)))];
    });
  });
}

/** The areas that are not marked yet. */
export const newAreas = (found: Area[], known: Area[]): Area[] => found.filter((area) => !known.some((other) => holds(other, area, 0.5)));

/** The words from one point to another, as a user marks text with the pointer. A click takes one word. Null: there is no level text to mark. */
export function wordsBetween(letters: Letter[], from: readonly [number, number], to: readonly [number, number]): Area[] | null {
  const lines = rowsOf(letters.filter((letter) => letter.angle === 0), []).flatMap((row) => row.pieces);
  if (!lines.length) return null;
  const distance = (line: Line, [x, y]: readonly [number, number]): number => {
    const [across, down] = [Math.max(line.x - x, x - line.right, 0), Math.max(line.base - 0.85 * line.size - y, y - line.base - 0.25 * line.size, 0)];
    return Math.hypot(across * 0.5, down * 3);
  };
  const nearest = (point: readonly [number, number]): Line => lines.reduce((best, line) => (distance(line, point) < distance(best, point) ? line : best));
  const isClick = isPress(from, to);
  const [start, end] = [nearest(from), nearest(to)];
  // A click or a drag far away from all text marks nothing.
  if (distance(start, from) > (isClick ? 1 : 3 * start.size) && (isClick || distance(end, to) > 3 * end.size)) return [];
  const isDown = start.base < end.base || (start.base === end.base && from[0] <= to[0]);
  const [[first, firstX], [last, lastX]] = isDown ? [[start, from[0]], [end, to[0]]] as const : [[end, to[0]], [start, from[0]]] as const;
  const isOneRow = Math.abs(first.base - last.base) < 0.3 * first.size;
  const [left, right] = [Math.min(first.x, last.x), Math.max(first.right, last.right)];
  return lines.filter((line) => line.base >= first.base - 0.01 && line.base <= last.base + 0.01 && line.x < right && line.right > left).flatMap((line) => {
    const [low, high] = [isOneRow || line.base === first.base ? firstX : -Infinity, isOneRow || line.base === last.base ? lastX : Infinity];
    const own = line.words.flatMap((word) => word.letters);
    let n = 0;
    const picked = line.words.flatMap((word) => {
      const range = [n, (n += word.letters.length) - 1] as const;
      return word.right >= low && word.x <= high ? [range] : [];
    });
    return picked.length ? [areaOf(own, picked[0]![0], picked.at(-1)![1])] : [];
  });
}
