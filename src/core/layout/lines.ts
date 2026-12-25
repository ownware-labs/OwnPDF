import { around, isWide, median, within, type Area, type Letter, type Link, type Style } from './page.ts';

/** Turns letters into rows of text. */

export interface Run { text: string; style: Style; url: string | null; raise: 'up' | 'down' | null }
/** One word, or one Chinese letter, with its place on the line. "spaced": a space stands before it. "letters" are the ones that it is made of. */
export interface Word { text: string; x: number; right: number; spaced: boolean; letters: Letter[] }
/** Text on one line without a wide gap in it. */
export interface Line extends Area { base: number; size: number; runs: Run[]; words: Word[] }
export interface Row { base: number; pieces: Line[] }

/** A gap that is wider than this many letter heights starts a new piece: it may be a gutter or the next cell of a table. */
const WIDE_GAP = 0.9;
const WORD_GAP = 0.17;
/** Chinese text next to Latin text gets a small gap that is no space. */
const WORD_GAP_WIDE = 0.5;
/** The same for a gap with no space in it, in a text that has spaces elsewhere. Then somebody moved to a new place there. */
const MOVED_GAP = 0.35;
/** A raised or lowered letter is smaller than this part of the text beside it. */
const SMALL = 0.86;

const SIGNS: Record<string, string> = {
  '\ufb00': 'ff', '\ufb01': 'fi', '\ufb02': 'fl', '\ufb03': 'ffi', '\ufb04': 'ffl', '\ufb05': 'st', '\ufb06': 'st', '\u00a0': ' ', '\u2002': ' ', '\u2003': ' ', '\u2009': ' ', '\u3000': ' ',
  // Word takes its bullets from the fonts Symbol and Wingdings, which have their own numbers.
  '\uf0b7': '•', '\uf0a7': '▪', '\uf0d8': '‣', '\uf0fc': '✓', '\uf06f': '○', '\uf0a8': '○', '\uf076': '▪',
};
/** Signs that take no place on the page. */
const UNSEEN = /[\p{Cc}\u200b\ufeff]/u;
export const clean = (text: string): string => SIGNS[text] ?? (UNSEEN.test(text) ? '' : text);
export const plain = (runs: Run[]): string => runs.map((run) => run.text).join('');

const sameStyle = (a: Style, b: Style): boolean => a === b || (a.font === b.font && a.bold === b.bold && a.italic === b.italic && a.color === b.color && Math.abs(a.size - b.size) < 0.3);

/** Adds text to the last run when it looks the same. */
export function addRun(runs: Run[], run: Run): void {
  const last = runs.at(-1);
  if (last && last.url === run.url && last.raise === run.raise && sameStyle(last.style, run.style)) runs[runs.length - 1] = { ...last, text: last.text + run.text };
  else runs.push(run);
}

interface Band { base: number; size: number; letters: Letter[] }

/** Letters that stand on nearly the same line. Small raised or lowered letters join the line beside them. */
function bands(letters: Letter[]): Band[] {
  const out: Band[] = [];
  for (const letter of [...letters].sort((a, b) => a.base - b.base)) {
    const last = out.at(-1);
    if (last && letter.base - last.base <= 0.25 * Math.min(letter.style.size, last.size)) last.letters.push(letter);
    else out.push({ base: letter.base, size: letter.style.size, letters: [letter] });
  }
  for (const band of out) band.size = median(band.letters.map((letter) => letter.style.size));
  // In a page with columns, a raised letter can be level with a line of the other column. So each small letter looks for the line beside it.
  const beside = (letter: Letter, other: Letter) => Math.min(Math.abs(letter.x - other.right), Math.abs(other.x - letter.right)) < 0.4 * other.style.size;
  for (const [i, band] of out.entries()) {
    const others = [1, -1, 2, -2, 3, -3].flatMap((step) => out[i + step] ?? []);
    const most = Math.max(0, ...others.map((other) => other.size));
    let [host, before]: [Band | undefined, Letter | undefined] = [undefined, undefined];
    band.letters = [...band.letters].sort((a, b) => a.x - b.x).filter((letter) => {
      if (letter.style.size >= SMALL * most || !letter.text.trim()) return true;
      const fits = (other: Band) => letter.base > other.base - 0.75 * other.size && letter.base < other.base + 0.45 * other.size
        && other.letters.some((large) => large.text.trim() && letter.style.size < SMALL * large.style.size && beside(letter, large));
      const follows = host && before && beside(letter, before) ? host : undefined;
      host = follows ?? (fits(band) ? undefined : others.find(fits));
      before = letter;
      host?.letters.push(letter);
      return !host;
    });
  }
  return out.filter((band) => band.letters.length > 0);
}

function piecesOf({ letters, base, size }: Band, links: Link[], spaced: boolean): Line[] {
  const out: Line[] = [];
  let last: Letter | null = null;
  let space = false;
  for (const letter of [...letters].sort((a, b) => a.x - b.x)) {
    const text = clean(letter.text);
    if (!text.trim()) {
      space ||= text !== '';
      continue;
    }
    // Some programs make bold text by drawing it two times.
    if (last?.text === letter.text && letter.x - last.x < 0.1 * size) continue;
    const gap = last ? letter.x - last.right : Infinity;
    const wide = last !== null && (isWide(last.text) || isWide(letter.text));
    const own = letter.style.size;
    const raise = own < SMALL * size && Math.abs(letter.base - base) > 0.1 * size ? (letter.base < base ? 'up' : 'down') : null;
    const url = links.find((link) => within(link, (letter.x + letter.right) / 2, letter.base - own * 0.3))?.url ?? null;
    if (gap > WIDE_GAP * size || (spaced && !space && !wide && gap > MOVED_GAP * size)) out.push({ x: letter.x, right: letter.right, y: base - size * 0.8, bottom: base + size * 0.2, base, size, runs: [], words: [] });
    const piece = out.at(-1)!;
    const before = space || gap > (wide ? WORD_GAP_WIDE : WORD_GAP) * size ? piece.runs.at(-1) : undefined;
    // The space after a raised letter or a link is a normal space.
    const moved = before && ((before.raise && !raise) || (before.url && before.url !== url));
    if (before && !moved) before.text += ' ';
    addRun(piece.runs, { text: moved ? ` ${text}` : text, style: letter.style, url, raise });
    piece.right = Math.max(piece.right, letter.right);
    const word = piece.words.at(-1);
    if (!word || before || wide) piece.words.push({ text, x: letter.x, right: letter.right, spaced: Boolean(before), letters: [letter] });
    else {
      [word.text, word.right] = [word.text + text, Math.max(word.right, letter.right)];
      word.letters.push(letter);
    }
    last = letter;
    space = false;
  }
  return out;
}

export function rowsOf(letters: Letter[], links: Link[]): Row[] {
  const spaced = letters.filter((letter) => letter.text === ' ').length > 0.05 * letters.length;
  return bands(letters).map((band) => ({ base: band.base, pieces: piecesOf(band, links, spaced) })).filter((row) => row.pieces.length > 0);
}

/** Makes one line from the pieces of a row. "\t" stands for the wide gap. */
export function joined(pieces: Line[]): Line {
  const runs: Run[] = [];
  for (const [i, piece] of pieces.entries()) {
    if (i) addRun(runs, { ...runs.at(-1)!, text: piece.x - pieces[i - 1]!.right > WIDE_GAP * piece.size ? '\t' : ' ' });
    for (const run of piece.runs) addRun(runs, run);
  }
  return { ...around(pieces), base: pieces[0]!.base, size: Math.max(...pieces.map((piece) => piece.size)), runs, words: pieces.flatMap((piece) => piece.words.map((word, i) => (i ? word : { ...word, spaced: true }))) };
}
