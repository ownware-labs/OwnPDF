import { VISIBLE, differentAreas, type Pixels } from '../compare/look.ts';
import type { Area, Letter } from '../layout/page.ts';
import { cover } from '../redact/look.ts';
import type { BlockEdit } from './blocks.ts';
import type { PageResult } from './change.ts';

/** Checks that a changed text is really on the page. */

/** True when the whole area has one color. */
export function isEmptyPlace({ width, height, data }: Pixels, area: Area, scale: number): boolean {
  const [left, right] = [Math.max(0, Math.floor(area.x * scale)), Math.min(width, Math.ceil(area.right * scale))];
  const [top, bottom] = [Math.max(0, Math.floor(area.y * scale)), Math.min(height, Math.ceil(area.bottom * scale))];
  // A letter that lies outside the page cannot be seen.
  if (left >= right || top >= bottom) return false;
  const first = (top * width + left) * 4;
  for (let y = top; y < bottom; y += 1) {
    for (let at = (y * width + left) * 4; at < (y * width + right) * 4; at += 4) if ([0, 1, 2].some((channel) => Math.abs(data[at + channel]! - data[first + channel]!) > VISIBLE)) return false;
  }
  return true;
}

const bare = (text: string): string[] => Array.from(text.normalize('NFKC').replace(/[\s\u00ad-]/g, ''));

/** True when a reader finds every letter of a line at its place. Others can be there too, such as those of a text below it. */
export function isAsWritten({ area, text }: { area: Area; text: string }, letters: Letter[]): boolean {
  const found = new Map<string, number>();
  const inside = letters.filter((letter) => letter.base > area.y && letter.base < area.bottom && letter.right > area.x && letter.x < area.right);
  for (const letter of inside.flatMap((entry) => bare(entry.text))) found.set(letter, (found.get(letter) ?? 0) + 1);
  return bare(text).every((letter) => {
    const left = found.get(letter) ?? 0;
    found.set(letter, left - 1);
    return left > 0;
  });
}

/** "weak": the font of the document did not write a new letter. "spoiled": something else on the page changed. */
export type Verdict = 'fine' | 'weak' | 'spoiled';

/** Compares a page before and after its change. "letters" are those that a reader finds now, and "scale" is the size of both pictures. */
export function judge(old: Pixels, now: Pixels, scale: number, letters: Letter[], { areas, lines, fresh }: Pick<PageResult, 'areas' | 'lines' | 'fresh'>): Verdict {
  if (fresh.some((area) => isEmptyPlace(now, area, scale)) || !lines.every((line) => isAsWritten(line, letters))) return 'weak';
  const [before, after] = [old, now].map(({ width, height, data }): Pixels => {
    const image = { width, height, data: data.slice() };
    cover(image, areas, scale, '#ffffff', 1);
    return image;
  });
  return differentAreas(before!, after!, scale).length ? 'spoiled' : 'fine';
}

/** A weak page gets the bundled fonts in the next round. With them, there is nothing more to try. */
export const isStuck = (verdict: Verdict, hasBundledFonts: boolean): boolean => verdict === 'spoiled' || (verdict === 'weak' && hasBundledFonts);

/** More words than this do not help in a message. */
const MOST_WORDS = 6;
/** The words that another font had to write. Empty: there are none, or the user chose that font. */
export function replacedWords(edits: Pick<BlockEdit, 'font'>[], results: Iterable<Pick<PageResult, 'marks'>>): string {
  if (!edits.some((edit) => edit.font === 'own')) return '';
  const words = [...new Set([...results].flatMap((result) => result.marks.map((mark) => mark.text)))];
  return words.slice(0, MOST_WORDS).join(', ') + (words.length > MOST_WORDS ? ' …' : '');
}
