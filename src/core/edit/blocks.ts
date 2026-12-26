import type { Pixels } from '../compare/look.ts';
import { likeFont, type LikeFont } from '../fonts/like.ts';
import { clean, type Line, type Word } from '../layout/lines.ts';
import { around, isWide, median, type Area, type Letter, type PageText } from '../layout/page.ts';
import { BULLET, MARKER, type Paragraph } from '../layout/paragraphs.ts';
import { paragraphsOn } from '../layout/story.ts';
import type { Align } from '../marks.ts';

/** Cuts a page into texts that the user can change: a paragraph, the sign of a list item, or a piece of a line. */

/** Null: a space that the page shows only as a gap. */
export interface Piece { text: string; letter: Letter | null }
/** "glue" is what stands between this line and the next one when both become one line. "-" is a hyphen that goes away. */
export interface BlockLine { x: number; right: number; base: number; pieces: Piece[]; glue: ' ' | '' | '-' }
export interface TextBlock extends Area {
  id: string;
  lines: BlockLine[];
  text: string;
  size: number;
  color: string;
  like: LikeFont;
  bold: boolean;
  italic: boolean;
  align: Align;
  /** The lines end at the same place, because their spaces are wider. */
  justified: boolean;
  /** From one line to the next. */
  step: number;
  /** The place that a longer text can use. */
  from: number;
  to: number;
  /** The color behind the text. */
  ground: string;
}

/** A changed text. "own" is the font of the document. A color of null keeps the colors that the text has. */
export interface BlockEdit { page: number; block: TextBlock; text: string; size: number; color: string | null; font: 'own' | LikeFont; bold: boolean; dx: number; dy: number }

/** A gap that is wider than this many letter heights is a jump to another place, and no space. */
const JUMP = 2;
/** A list sign stands alone when the text after it starts at a place of its own. */
const SIGN_GAP = 0.5;
const STEP = 1.2;
/** The edge that text keeps free on the page, and beside other things, in points. */
const [EDGE, BESIDE] = [10, 4];

export const textOfLine = (line: BlockLine): string => line.pieces.map((piece) => piece.text).join('');
/** The text as one line for each paragraph, as a person would write it. */
export const textOf = (lines: BlockLine[]): string => lines.map((line, i) => {
  const text = textOfLine(line);
  return i === lines.length - 1 ? text : line.glue === '-' ? text.slice(0, -1) : text + line.glue;
}).join('');

const lettersOf = (lines: BlockLine[]): Letter[] => lines.flatMap((line) => line.pieces.flatMap((piece) => piece.letter ?? []));

function lineOf(words: Word[], base: number): BlockLine {
  const pieces = words.flatMap((word, i): Piece[] => [...(i && word.spaced ? [{ text: ' ', letter: null }] : []), ...word.letters.map((letter) => ({ text: clean(letter.text), letter }))]);
  return { x: words[0]!.x, right: Math.max(...words.map((word) => word.right)), base, pieces, glue: ' ' };
}

/** The words of a line, cut at each jump. */
function parts(words: Word[], size: number): Word[][] {
  const out: Word[][] = [];
  for (const [i, word] of words.entries()) {
    if (!i || word.x - words[i - 1]!.right > JUMP * size) out.push([word]);
    else out.at(-1)!.push(word);
  }
  return out;
}

/** The number of words that are the sign of a list item, when the sign stands alone. */
function signWords({ words, size }: Line, next: Line | undefined): number {
  const found = MARKER.exec(words.map((word, i) => (i && word.spaced ? ' ' : '') + word.text).join(''));
  if (!found) return 0;
  let [count, length] = [0, 0];
  while (length < found[0].trimEnd().length && count < words.length) length += words[count++]!.text.length;
  const after = words[count];
  if (!after) return 0;
  const isApart = BULLET.test(found[0].concat('x')) || after.x - words[count - 1]!.right > SIGN_GAP * size || (next !== undefined && Math.abs(next.x - after.x) < 0.2 * size);
  return isApart ? count : 0;
}

type Draft = Pick<TextBlock, 'lines' | 'align' | 'justified' | 'step'> & { room: number };

function draftsOf({ source, align, size, step, end }: Paragraph): Draft[] {
  const alone = (words: Word[], base: number): Draft => ({ lines: [lineOf(words, base)], align: 'left', justified: false, step: STEP * size, room: 0 });
  const count = signWords(source[0]!, source[1]);
  const lines = source.map((line, i) => parts(i ? line.words : line.words.slice(count), line.size));
  const sign = count ? [alone(source[0]!.words.slice(0, count), source[0]!.base)] : [];
  if (lines.some((line) => line.length > 1)) return [...sign, ...lines.flatMap((line, i) => line.map((words) => alone(words, source[i]!.base)))];
  const own = lines.map(([words], i) => lineOf(words!, source[i]!.base));
  for (const [i, line] of own.slice(0, -1).entries()) {
    const [before, after] = [textOfLine(line), textOfLine(own[i + 1]!)];
    line.glue = /\u00ad$/.test(before) || (/\p{L}[-‐]$/u.test(before) && /^\p{Ll}/u.test(after)) ? '-' : isWide(before.slice(-1)) && isWide(after) ? '' : ' ';
  }
  const ends = own.slice(0, -1).map((line) => line.right);
  const most = Math.max(...own.map((line) => line.right));
  const justified = align === 'left' && ends.length > 0 && ends.every((right) => Math.abs(right - (ends.length > 1 ? most : end)) < 0.15 * size);
  return [...sign, { lines: own, align, justified, step: step || STEP * size, room: own.length > 1 ? most : 0 }];
}

const mostOf = <T>(letters: Letter[], value: (letter: Letter) => T): T => {
  const sums = new Map<T, number>();
  for (const letter of letters) sums.set(value(letter), (sums.get(value(letter)) ?? 0) + 1);
  return [...sums].sort((a, b) => b[1] - a[1])[0]![0];
};

/** "colorAt" gives the color behind an area. */
export function blocksOf(page: PageText, colorAt: (area: Area) => string): TextBlock[] {
  const seen: PageText = { ...page, letters: page.letters.filter((letter) => !letter.style.hidden) };
  const paragraphs = paragraphsOn(seen);
  const left = Math.min(...paragraphs.map((paragraph) => paragraph.x));
  const drafts = paragraphs.flatMap(draftsOf).map((draft) => {
    const letters = lettersOf(draft.lines);
    const size = mostOf(letters, (letter) => letter.style.size);
    const area = around(draft.lines.map((line) => ({ x: line.x, right: line.right, y: line.base - 0.8 * size, bottom: line.base + 0.25 * size })));
    return { ...draft, letters, size, area };
  });
  const walls = [...drafts.map(({ area }) => area), ...page.rules.filter((rule) => rule.right - rule.x < 1)];
  return drafts.map(({ letters, room, area, size, ...draft }, i): TextBlock => {
    const level = walls.filter((wall) => wall !== area && wall.y < area.bottom && wall.bottom > area.y);
    // One line can grow up to the next thing beside it. A paragraph keeps its width.
    const free = Math.min(Math.max(area.right, page.width - Math.max(EDGE, left)), ...level.filter((wall) => wall.x >= area.right).map((wall) => wall.x - BESIDE));
    const start = Math.max(Math.min(area.x, Math.max(EDGE, left)), ...level.filter((wall) => wall.right <= area.x).map((wall) => wall.right + BESIDE));
    const styles = letters.map((letter) => letter.style);
    return {
      ...draft, ...area, id: String(i), text: textOf(draft.lines), size, color: mostOf(letters, (letter) => letter.style.color), like: likeFont(mostOf(letters, (letter) => letter.style.font)),
      bold: styles.filter((style) => style.bold).length * 2 > styles.length, italic: styles.filter((style) => style.italic).length * 2 > styles.length,
      from: room ? area.x : Math.min(start, area.x), to: room || Math.max(free, area.right), ground: colorAt(area),
    };
  });
}

/** The usual space between two words, as a share of the letter size. */
export function spaceOf({ lines, size, justified }: Pick<TextBlock, 'lines' | 'size' | 'justified'>): number {
  const gaps = lines.map((line) => line.pieces.flatMap((piece, i) => {
    const [before, after] = [line.pieces[i - 1]?.letter, line.pieces[i + 1]?.letter];
    return piece.letter || !before || !after ? [] : [after.x - before.right];
  }));
  // The lines of a justified text have wider spaces. Only its last line can have normal ones.
  const all = gaps.flat();
  const gap = justified ? Math.min(...all) : median(all);
  return all.length && Number.isFinite(gap) ? Math.min(Math.max(gap / size, 0.15), 0.6) : 0.27;
}

/** The color that most of an area has. */
export function groundOf({ width, height, data }: Pixels, area: Area, scale: number): string {
  const counts = new Map<number, number>();
  const [left, right, top, bottom] = [Math.max(0, Math.floor(area.x * scale)), Math.min(width, Math.ceil(area.right * scale)), Math.max(0, Math.floor(area.y * scale)), Math.min(height, Math.ceil(area.bottom * scale))];
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const at = (y * width + x) * 4;
      const color = data[at]! * 65_536 + data[at + 1]! * 256 + data[at + 2]!;
      counts.set(color, (counts.get(color) ?? 0) + 1);
    }
  }
  const [best] = [...counts].sort((a, b) => b[1] - a[1]);
  return `#${(best?.[0] ?? 0xffffff).toString(16).padStart(6, '0')}`;
}
