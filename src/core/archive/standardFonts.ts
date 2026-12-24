import type { FontProgram } from '../fonts/program.ts';
import type { PdfObjects } from './objects.ts';

/** The 14 fonts that a PDF can use without holding them. An archive file must hold every font, so a free font with the same widths takes the place. */

export type StandardName = 'Courier' | 'Courier-Bold' | 'Courier-Oblique' | 'Courier-BoldOblique' | 'Helvetica' | 'Helvetica-Bold' | 'Helvetica-Oblique' | 'Helvetica-BoldOblique' | 'Times-Roman' | 'Times-Bold' | 'Times-Italic' | 'Times-BoldItalic' | 'Symbol' | 'ZapfDingbats';

export interface StandardFont {
  data: Uint8Array;
  program: FontProgram;
  /** The own order of the two fonts with signs. Null for fonts with letters. */
  order: (string | null)[] | null;
}

const FAMILIES: [RegExp, string][] = [[/^(helvetica|arial(mt)?)$/, 'Helvetica'], [/^times(newroman(ps)?(mt)?)?$/, 'Times'], [/^courier(new(ps)?(mt)?)?$/, 'Courier']];

/** "ABCDEF+Arial,Bold" and "TimesNewRomanPS-BoldMT" are names of standard fonts too. Null for all other fonts. */
export function standardName(name: string): StandardName | null {
  const plain = name.replace(/^\//, '').replace(/^[A-Z]{6}\+/, '').replaceAll(' ', '');
  if (plain === 'Symbol' || plain === 'ZapfDingbats') return plain;
  const [, family, look = ''] = /^([^,-]+)[,-]?(.*)$/.exec(plain.toLowerCase()) ?? [];
  const style = look.replace(/mt$/, '');
  const found = FAMILIES.find(([pattern]) => pattern.test(family ?? ''))?.[1];
  if (!found || !/^(roman|regular|normal|bold|italic|oblique|bolditalic|boldoblique)?$/.test(style)) return null;
  const [bold, slanted] = [style.includes('bold'), /italic|oblique/.test(style)];
  if (found === 'Times') return bold ? (slanted ? 'Times-BoldItalic' : 'Times-Bold') : slanted ? 'Times-Italic' : 'Times-Roman';
  return `${found}${bold || slanted ? '-' : ''}${bold ? 'Bold' : ''}${slanted ? 'Oblique' : ''}` as StandardName;
}

export const FONT_FILES = ['/FontFile', '/FontFile2', '/FontFile3'] as const;

/** The standard fonts that this file uses without holding them. */
export function missingStandardFonts(objects: PdfObjects): StandardName[] {
  const found = new Set<StandardName>();
  for (const [ref] of objects.all) {
    const font = objects.dict(ref);
    if (font?.['/Type'] !== '/Font' || !/^\/(Type1|MMType1|TrueType)$/.test(objects.name(font['/Subtype']))) continue;
    const descriptor = objects.dict(font['/FontDescriptor']);
    const name = standardName(objects.name(font['/BaseFont']));
    if (name && !FONT_FILES.some((key) => descriptor?.[key])) found.add(name);
  }
  return [...found];
}

const [FIXED, SERIF, SYMBOLIC, LETTERS, ITALIC] = [1, 2, 4, 32, 64];

/** Puts the free font into the file. The text, its numbers and its widths stay the same. */
export function holdStandardFont(objects: PdfObjects, font: Record<string, unknown>, name: StandardName, { data, order }: StandardFont): void {
  const [bold, slanted] = [name.includes('Bold'), /Italic|Oblique/.test(name)];
  const own = `/OwnPDF-${name}`;
  const file = objects.add({ '/Subtype': '/Type1C' }, data);
  const flags = (order ? SYMBOLIC : LETTERS) + (name.startsWith('Courier') ? FIXED : 0) + (/^(Times|Courier)/.test(name) ? SERIF : 0) + (slanted ? ITALIC : 0);
  Object.assign(font, {
    '/Subtype': '/Type1', '/BaseFont': own,
    '/FontDescriptor': objects.add({
      '/Type': '/FontDescriptor', '/FontName': own, '/Flags': flags, '/FontBBox': [-200, -300, 1200, 1000], '/ItalicAngle': slanted ? -12 : 0,
      '/Ascent': 800, '/Descent': -210, '/CapHeight': 700, '/StemV': bold ? 140 : 80, '/FontFile3': file,
    }),
  });
}
