import type { Matrix, Point } from '../matrix.ts';
import { leaning, type Area, type Letter, type Style } from './page.ts';

/** Makes letters with a style from what a PDF engine says about each sign. */

/** Degrees, counter-clockwise, from 0 to 359. */
export const angleOf = (matrix: Matrix): number => Math.round((Math.atan2(-matrix[1], matrix[0]) * 180) / Math.PI + 360) % 360;

/** "size" is the size before the matrix, and "color" has three parts from 0 to 255. No matrix or no color: the engine does not know it. */
export interface RawStyle { matrix: Matrix | null; size: number; font: string; weight: number; slanted: boolean; color: [number, number, number] | null; hidden: boolean }

const hex = (value: number): string => Math.max(0, Math.min(255, value)).toString(16).padStart(2, '0');

/** Many fonts say only in their name that they are bold or italic. */
export function styleOf({ matrix, size, font, weight, slanted, color, hidden }: RawStyle): Style {
  // The file has only a part of most fonts. Six letters and a plus mark such a part.
  const name = font.replace(/^[A-Z]{6}\+/, '');
  return {
    size: Math.round((matrix ? Math.hypot(matrix[2], matrix[3]) * size : size) * 10) / 10 || 10, font: name, color: `#${(color ?? [0, 0, 0]).map(hex).join('')}`,
    bold: weight >= 600 || /bold|black|heavy|demi/i.test(name), italic: slanted || /italic|oblique/i.test(name), hidden,
  };
}

/** One sign of the text. "index" is its number in the text, "at" the place where the font starts it, and "box" the level box around it. */
export interface RawSign { index: number; code: number; at: Point; box: Area; angle: number; style: Style }

/** The length of a turned letter along its line, from the level box around it. */
function lengthAlong(width: number, height: number, angle: number, size: number): number {
  const [cos, sin] = [Math.abs(Math.cos((angle * Math.PI) / 180)), Math.abs(Math.sin((angle * Math.PI) / 180))];
  return Math.max(0, cos > sin ? (width - size * sin) / cos : (height - size * cos) / sin);
}

/** The engine writes these for a sign without a meaning. */
export const hasNoMeaning = (code: number): boolean => code === 0 || code === 0xfffe || code === 0xffff;
/** The engine writes this for a hyphen at the end of a line. */
const LAST_HYPHEN = 2;

export function lettersOf(signs: RawSign[]): Letter[] {
  const out: (Letter & { start: number })[] = [];
  let place = -2;
  for (const { index, code, at: [x, base], box, angle, style } of signs) {
    const right = leaning(angle) === 0 ? box.right : x + lengthAlong(box.right - box.x, box.bottom - box.y, angle, style.size);
    const text = code === LAST_HYPHEN ? '-' : String.fromCodePoint(code);
    const last = out.at(-1);
    // One sign can stand for several letters, such as "ffi". They all have the same place.
    if (last && place === index - 1 && last.style === style && last.start === x && last.base === base && text.trim()) {
      last.text += text;
      last.right = Math.max(last.right, right);
    } else out.push({ text, x: angle === 0 ? box.x : x, right, base, angle, style, start: x });
    place = index;
  }
  return out.map(({ start, ...letter }) => (Math.abs(start - letter.x) < 0.01 ? letter : { ...letter, origin: start }));
}
