import { FONT_FILES } from '../archive/standardFonts.ts';
import { isDict, type Dict, type PdfObjects, type Value } from '../archive/objects.ts';
import { readCff } from './cff.ts';
import { PLAIN_MAP, readCodeMap, type CodeMap } from './cmap.ts';
import { ENCODINGS, letterOf, type Encoding } from './names.ts';
import type { FontProgram } from './program.ts';
import { readTrueType } from './trueType.ts';
import { readType1 } from './type1.ts';

/** Reads what a PDF says about its fonts: the order of the letters, their widths and the font file. */

/** Large fonts keep their settings one step deeper. */
export const innerFont = (objects: PdfObjects, font: Dict): Dict | null => objects.dict(objects.list(font['/DescendantFonts'])[0]);

export interface FontFile { settings: Dict; program: FontProgram; isTrueType: boolean }

/** The font file inside the PDF. "owner" is the small font, or the inner part of a large one. It throws a RangeError when the file ends too early. */
export function fontFile(objects: PdfObjects, owner: Dict): FontFile | null {
  const settings = objects.dict(owner['/FontDescriptor']);
  const key = FONT_FILES.find((name) => settings?.[name]);
  const data = key && objects.data(settings![key]);
  if (!settings || !data) return null;
  const isTrueType = key === '/FontFile2';
  const isWhole = isTrueType || objects.name(objects.dict(settings[key])?.['/Subtype']) === '/OpenType';
  return { settings, program: key === '/FontFile' ? readType1(data) : isWhole ? readTrueType(data) : readCff(data), isTrueType };
}

/** The map from the numbers in a text to the signs of a large font. Null: the map is one of the large ones with a public name, which are not part of the app. */
export function codeMapOf(objects: PdfObjects, encoding: Value | undefined): CodeMap | null {
  const value = isDict(objects.get(encoding)) ? encoding : objects.get(encoding);
  if (value === '/Identity-H' || value === '/Identity-V') return PLAIN_MAP;
  const [data, settings] = [objects.data(value), objects.dict(value)];
  if (!data || !settings || settings['/UseCMap']) return null;
  const map = readCodeMap(data);
  return map.incomplete ? null : map;
}

/** The data of a map says that the text runs from top to bottom. */
export const mapsVertical = (data: Uint8Array | null): boolean => !!data && /\/WMode\s+1\b/.test(String.fromCharCode(...data.subarray(0, 4000)));
export const isVertical = (objects: PdfObjects, encoding: Value | undefined): boolean =>
  objects.get(encoding) === '/Identity-V' || objects.number(objects.dict(encoding)?.['/WMode']) === 1 || mapsVertical(objects.data(encoding));

export function largeWidths(objects: PdfObjects, inner: Dict): Map<number, number> {
  const [list, out] = [objects.list(inner['/W']).map((part) => objects.get(part)), new Map<number, number>()];
  for (let i = 0; i < list.length;) {
    const [first, second] = [list[i] as number, list[i + 1]!];
    if (Array.isArray(second)) {
      second.forEach((width, by) => out.set(first + by, objects.number(width) ?? 0));
      i += 2;
    } else {
      for (let cid = first; cid <= (second as number) && cid < 65_536; cid += 1) out.set(cid, list[i + 2] as number);
      i += 3;
    }
  }
  return out;
}

/** The names for the numbers 0 to 255, and the name of the order that they start from. */
export function encodingOf(objects: PdfObjects, font: Dict): { base: string; names: Encoding; changed: string[] } {
  const value = objects.get(font['/Encoding']);
  const base = typeof value === 'string' ? value : isDict(value) ? objects.name(value['/BaseEncoding']) : '';
  const start = ENCODINGS[base as keyof typeof ENCODINGS] as Encoding | undefined;
  const names = start ? [...start] : Array.from({ length: 256 }, () => null as string | null);
  const changed: string[] = [];
  let at = 0;
  for (const part of isDict(value) ? objects.list(value['/Differences']) : []) {
    if (typeof part === 'number') at = part;
    else if (typeof part === 'string') {
      names[at++] = part.slice(1);
      changed.push(part.slice(1));
    }
  }
  return { base, names, changed };
}

export const letterNamed = (name: string | null | undefined): string | null => {
  const letter = letterOf(name ?? '');
  return letter === null ? null : String.fromCodePoint(letter);
};
/** The map that a font brings for search and copy. */
export function copyMap(objects: PdfObjects, font: Dict): CodeMap | null {
  const data = objects.data(font['/ToUnicode']);
  return data && readCodeMap(data);
}
