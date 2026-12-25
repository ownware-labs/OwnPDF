import { standardName, type StandardFont, type StandardName } from '../archive/standardFonts.ts';
import type { Dict, PdfObjects } from '../archive/objects.ts';
import { numberOf } from '../fonts/cmap.ts';
import { codeMapOf, copyMap, encodingOf, fontFile, innerFont, isVertical, largeWidths, letterNamed } from '../fonts/dictionary.ts';
import { ENCODINGS, letterOf } from '../fonts/names.ts';
import type { FontProgram } from '../fonts/program.ts';

/** What the text on a page needs to know about its font: where each letter starts, how wide it is, and which letter it is. */

export interface TextFont {
  /** Cuts a text into the bytes of its letters. */
  cut: (bytes: string) => string[];
  /** The width of a letter, as a share of the letter size. */
  width: (bytes: string) => number;
  letters: (bytes: string) => string | null;
  /** How far the letters reach above and below their line, as shares of the letter size. */
  top: number;
  bottom: number;
  /** The bytes that write a letter. Null: the font does not have it. */
  bytes: (letter: string) => string | null;
}
export type StandardFonts = ReadonlyMap<StandardName, StandardFont>;

/** Most letters stay between these two lines. The few that do not, such as "Å", reach over them by a little. */
export const [TOP, BOTTOM] = [0.76, -0.22];
const single = (text: string): string[] => Array.from(text);
const pair = (code: number): string => String.fromCharCode(code >> 8, code & 255);

/** The letters that a font can write. The first number wins when two have the same letter. */
function reverse(codes: string[], letters: TextFont['letters'], has: (bytes: string) => boolean): TextFont['bytes'] {
  let known: Map<string, string> | null = null;
  return (letter) => {
    if (!known) {
      known = new Map();
      for (const bytes of codes) {
        const written = letters(bytes);
        if (written && !known.has(written) && has(bytes)) known.set(written, bytes);
      }
    }
    return known.get(letter) ?? null;
  };
}

function readLarge(objects: PdfObjects, font: Dict): TextFont | null {
  const [inner, map] = [innerFont(objects, font), codeMapOf(objects, font['/Encoding'])];
  if (!inner || !map || isVertical(objects, font['/Encoding'])) return null;
  const [widths, usual, copy] = [largeWidths(objects, inner), objects.number(inner['/DW']) ?? 1000, copyMap(objects, font)];
  const letters = (bytes: string) => copy?.letters(numberOf(bytes)) ?? null;
  // Most of these fonts use two bytes for each letter. One byte alone is then only half a letter.
  const codes = (copy?.written() ?? []).flatMap((code) => [pair(code), String.fromCharCode(code & 255)].find((bytes) => numberOf(bytes) === code && map.cut(bytes).length === 1) ?? []);
  const width = (bytes: string) => (widths.get(map.character(numberOf(bytes)) ?? 0) ?? usual) / 1000;
  return { cut: map.cut, width, letters, top: TOP, bottom: BOTTOM, bytes: reverse(codes, letters, () => true) };
}

/** True when the font file has a sign for the number. */
function hasSign(program: FontProgram, code: number, name: string | null): boolean {
  if (program.named) return ((name ? program.named(name) : program.own?.(code)) ?? 0) > 0;
  const letter = letterOf(name ?? '');
  return (program.maps ?? []).some(({ sign }) => (letter !== null && sign(letter) > 0) || sign(0xf000 + code) > 0);
}

function readSmall(objects: PdfObjects, font: Dict, standard: StandardFonts): TextFont | null {
  const { names } = encodingOf(objects, font);
  const file = fontFile(objects, font);
  const known = standardName(objects.name(font['/BaseFont']));
  const free = known && !file ? standard.get(known) : undefined;
  const order = names.some((name) => name) ? names : (free?.order ?? ENCODINGS['/StandardEncoding']);
  const [first, widths, missing] = [objects.number(font['/FirstChar']) ?? 0, objects.list(font['/Widths']), objects.number(objects.dict(font['/FontDescriptor'])?.['/MissingWidth']) ?? 0];
  if (!widths.length && !free) return null;
  const width = (bytes: string): number => {
    const code = bytes.charCodeAt(0);
    if (!widths.length) return (free!.program.width(free!.program.named?.(order[code] ?? '') ?? 0) ?? 0) / 1000;
    return (objects.number(widths[code - first]) ?? missing) / 1000;
  };
  const copy = copyMap(objects, font);
  const letters = (bytes: string) => copy?.letters(bytes.charCodeAt(0)) ?? letterNamed(order[bytes.charCodeAt(0)]);
  const has = (bytes: string): boolean => {
    const code = bytes.charCodeAt(0);
    return width(bytes) > 0 && (!file || !!copy?.letters(code) || hasSign(file.program, code, order[code] ?? null));
  };
  return { cut: single, width, letters, top: TOP, bottom: BOTTOM, bytes: reverse(Array.from({ length: 256 }, (_, code) => String.fromCharCode(code)), letters, has) };
}

/** The letters of this font are small drawings with a scale of their own. */
function readDrawn(objects: PdfObjects, font: Dict): TextFont | null {
  const matrix = objects.list(font['/FontMatrix']).map((value) => objects.number(value) ?? 0);
  const [first, widths, { names }] = [objects.number(font['/FirstChar']) ?? 0, objects.list(font['/Widths']), encodingOf(objects, font)];
  if (matrix.length !== 6 || !widths.length) return null;
  const [, low = 0, , high = 0] = objects.list(font['/FontBBox']).map((value) => (objects.number(value) ?? 0) * matrix[3]!);
  const sized = high !== low;
  const copy = copyMap(objects, font);
  const letters = (bytes: string) => copy?.letters(bytes.charCodeAt(0)) ?? letterNamed(names[bytes.charCodeAt(0)]);
  const width = (bytes: string) => (objects.number(widths[bytes.charCodeAt(0) - first]) ?? 0) * matrix[0]!;
  return {
    cut: single, width, letters, top: sized ? Math.max(low, high) : TOP, bottom: sized ? Math.min(low, high) : BOTTOM,
    bytes: reverse(Array.from({ length: 256 }, (_, code) => String.fromCharCode(code)), letters, (bytes) => width(bytes) > 0),
  };
}

/** Null: the place of the letters cannot be known. */
export function readTextFont(objects: PdfObjects, font: Dict, standard: StandardFonts): TextFont | null {
  try {
    const kind = objects.name(font['/Subtype']);
    return kind === '/Type0' ? readLarge(objects, font) : kind === '/Type3' ? readDrawn(objects, font) : readSmall(objects, font, standard);
  } catch (error) {
    if (!(error instanceof RangeError || error instanceof TypeError)) throw error;
    return null;
  }
}
