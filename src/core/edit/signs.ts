import { diff } from '../compare/diff.ts';
import type { Letter } from '../layout/page.ts';
import type { BlockLine, Piece, TextBlock } from './blocks.ts';

/** Finds out which letters of a changed text are still those of the page. Everything that stays keeps its own look. */

/** One letter of the new text, or one sign that stands for several letters. */
export interface Sign {
  text: string;
  /** The letter of the page that it still is. */
  from: Letter | null;
  /** The letter of the page that it looks like. */
  like: Letter;
  /** How far "like" stands below its line. Raised letters have a number below zero. */
  drop: number;
  /** The place in the old text, and the old line. -1: it is new. */
  old: number;
  line: number;
}

interface Spot { char: string; piece: Piece | null; line: number }
/** A letter that stands higher or lower than its line by more than this share of its size is a raised one. */
const RAISED = 0.1;

function spotsOf(lines: BlockLine[]): Spot[] {
  return lines.flatMap((line, i) => {
    const own = line.pieces.flatMap((piece) => Array.from(piece.text, (char): Spot => ({ char, piece, line: i })));
    if (i === lines.length - 1) return own;
    return line.glue === '-' ? own.slice(0, -1) : line.glue ? [...own, { char: ' ', piece: null, line: i }] : own;
  });
}

const codes = (chars: string[]): number[] => chars.map((char) => char.codePointAt(0)!);

export function signsOf(block: Pick<TextBlock, 'lines'>, text: string): Sign[] {
  const spots = spotsOf(block.lines);
  const chars = Array.from(text);
  const kept = new Array<number>(chars.length).fill(-1);
  const hunks = diff(codes(spots.map((spot) => spot.char)), codes(chars));
  let [a, b] = [0, 0];
  for (const hunk of [...hunks, { a: spots.length, aEnd: spots.length, b: chars.length, bEnd: chars.length }]) {
    for (; b < hunk.b; b += 1) kept[b] = a++;
    [a, b] = [hunk.aEnd, hunk.bEnd];
  }
  const letterAt = (i: number): Letter | null => spots[i]?.piece?.letter ?? null;
  const dropOf = (letter: Letter): number => letter.base - bases.get(letter)!;
  const bases = new Map(block.lines.flatMap((line) => line.pieces.flatMap((piece) => (piece.letter ? [[piece.letter, line.base] as const] : []))));
  const isPlain = (letter: Letter | null): letter is Letter => letter !== null && Math.abs(dropOf(letter)) <= RAISED * letter.style.size;
  const near = (from: number, by: 1 | -1): Letter | null => {
    for (let i = from; i >= 0 && i < spots.length; i += by) if (isPlain(letterAt(i))) return letterAt(i);
    return null;
  };
  const first = letterAt(spots.findIndex((spot) => spot.piece?.letter))!;
  /** New letters look like those that they replace, else like the letter before them, else like the one after them. */
  const looks = hunks.map((hunk) => {
    const replaced = spots.slice(hunk.a, hunk.aEnd).map((spot) => spot.piece?.letter ?? null);
    const beside = hunk.a > 0 && !letterAt(hunk.a - 1) ? letterAt(hunk.aEnd) : null;
    return replaced.find(isPlain) ?? (isPlain(beside) ? beside : null) ?? near(hunk.a - 1, -1) ?? near(hunk.aEnd, 1) ?? replaced.find((letter) => letter !== null) ?? first;
  });
  const lookAt = (j: number): Letter => looks[hunks.findIndex((hunk) => j >= hunk.b && j < hunk.bEnd)] ?? first;

  const out: Sign[] = [];
  for (let j = 0; j < chars.length;) {
    const at = kept[j]!;
    const [spot, letter] = [spots[at], letterAt(at)];
    const count = spot?.piece ? Array.from(spot.piece.text).length : 1;
    const isStart = at === 0 || spots[at - 1]?.piece !== spot?.piece;
    const isWhole = letter !== null && isStart && Array.from({ length: count }, (_, n) => kept[j + n] === at + n).every(Boolean);
    const like = letter ?? (at >= 0 ? (near(at, -1) ?? near(at, 1) ?? first) : lookAt(j));
    if (isWhole) out.push({ text: spot!.piece!.text, from: letter, like: letter, drop: dropOf(letter), old: at, line: spot!.line });
    else out.push({ text: chars[j]!, from: null, like, drop: letter || !isPlain(like) ? dropOf(like) : 0, old: letter ? -1 : at, line: at >= 0 && !letter ? spot!.line : -1 });
    j += isWhole ? count : 1;
  }
  return out;
}

/** The place in the old text where each line starts. */
export function startsOf(lines: BlockLine[]): number[] {
  const spots = spotsOf(lines);
  return lines.map((_, i) => spots.findIndex((spot) => spot.line === i));
}
export const lengthOf = (lines: BlockLine[]): number => spotsOf(lines).length;
