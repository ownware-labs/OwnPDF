import type { Pixels } from '../compare/look.ts';
import type { Area, Letter } from '../layout/page.ts';

/** Checks that a changed text is really on the page. */

/** A step in the color that an eye can see. */
const STEP = 24;

/** True when the whole area has one color. */
export function isEmptyPlace({ width, height, data }: Pixels, area: Area, scale: number): boolean {
  const [left, right] = [Math.max(0, Math.floor(area.x * scale)), Math.min(width, Math.ceil(area.right * scale))];
  const [top, bottom] = [Math.max(0, Math.floor(area.y * scale)), Math.min(height, Math.ceil(area.bottom * scale))];
  // A letter that lies outside the page cannot be seen.
  if (left >= right || top >= bottom) return false;
  const first = (top * width + left) * 4;
  for (let y = top; y < bottom; y += 1) {
    for (let at = (y * width + left) * 4; at < (y * width + right) * 4; at += 4) if ([0, 1, 2].some((channel) => Math.abs(data[at + channel]! - data[first + channel]!) > STEP)) return false;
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
