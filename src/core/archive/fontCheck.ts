import { readCff } from '../fonts/cff.ts';
import { PLAIN_MAP, readCodeMap, type CodeMap } from '../fonts/cmap.ts';
import { ENCODINGS, letterOf, type Encoding } from '../fonts/names.ts';
import type { FontProgram } from '../fonts/program.ts';
import { readTrueType } from '../fonts/trueType.ts';
import { readType1 } from '../fonts/type1.ts';
import { usageOf, type Written } from '../content/usage.ts';
import { isDict, isReference, type Dict, type PdfObjects, type Value } from './objects.ts';
import { FONT_FILES, holdStandardFont, standardName, type StandardFont, type StandardName } from './standardFonts.ts';

/** Finds out if an archive file may show a text with a font: the font is in the file, and it has every sign of the text with the right width. */

interface Font {
  codes: (text: string) => number[];
  /** The sign in the font. 0 and null: the font has no such sign. */
  sign: (code: number) => number | null;
  /** The widths in the file and in the font must agree. */
  width: (code: number) => number | null;
  real: (code: number) => number | null;
  /** The letters that a reader copies. */
  letters: (code: number) => string | null;
}

const [SYMBOLIC, LETTERS] = [4, 32];
const NEARLY = 1;
/** These three stand for no letter at all. */
const NO_LETTERS = ['\u0000', '\ufeff', '\ufffe'];
const canBeCopied = (letters: string | null): boolean => !!letters && !NO_LETTERS.some((letter) => letters.includes(letter));
/** The file names that are not plain text. qpdf marks them with "n:". */
const isPlainName = (name: string): boolean => /^\/[\x21-\x7e]+$/.test(name);
const single = (text: string): number[] => Array.from(text, (letter) => letter.charCodeAt(0));

export class FontCheck {
  private readonly known = new Map<Dict, Font | null>();
  private readonly objects: PdfObjects;
  private readonly standard: ReadonlyMap<StandardName, StandardFont>;
  /** Level "u" of the standard: every letter can be copied. */
  private readonly needsLetters: boolean;

  constructor(objects: PdfObjects, standard: ReadonlyMap<StandardName, StandardFont>, needsLetters: boolean) {
    this.objects = objects;
    this.standard = standard;
    this.needsLetters = needsLetters;
  }

  /** Checks the texts that one page shows with a font, and corrects small faults in the font. */
  allows(ref: Value | undefined, { shown, hidden }: Written): boolean {
    const dict = this.objects.dict(ref);
    if (!dict) return false;
    const font = this.load(dict);
    const every = (texts: Set<string>, test: (code: number, font: Font) => boolean): boolean => !!font && [...new Set([...texts].flatMap(font.codes))].every((code) => test(code, font));
    const copies = (code: number, { letters }: Font) => !this.needsLetters || canBeCopied(letters(code));
    if (shown.size && !every(shown, (code, own) => {
      const [sign, width, real] = [own.sign(code), own.width(code), own.real(code)];
      return !!sign && width !== null && real !== null && Math.abs(width - real) <= NEARLY && copies(code, own);
    })) return false;
    // A text that nobody sees needs no font in the file. A font that is there must still have the signs.
    return !hidden.size || (font ? every(hidden, (code, own) => own.sign(code) !== 0 && copies(code, own)) : !this.needsLetters && !this.isHeld(dict));
  }

  private isHeld(dict: Dict): boolean {
    const inner = this.objects.dict(this.objects.list(dict['/DescendantFonts'])[0]) ?? dict;
    const descriptor = this.objects.dict(inner['/FontDescriptor']);
    return FONT_FILES.some((key) => descriptor?.[key]);
  }

  private load(dict: Dict): Font | null {
    if (!this.known.has(dict)) {
      let font: Font | null = null;
      try {
        font = this.read(dict);
      } catch (error) {
        // A font that ends too early or has no sense inside is a font that an archive cannot use.
        if (!(error instanceof RangeError || error instanceof TypeError)) throw error;
      }
      this.known.set(dict, font);
    }
    return this.known.get(dict)!;
  }

  private read(dict: Dict): Font | null {
    dict['/Type'] = '/Font';
    const kind = this.objects.name(dict['/Subtype']);
    if (kind === '/Type0') return this.readLarge(dict);
    if (kind === '/Type3') return this.readDrawn(dict);
    return kind === '/Type1' || kind === '/MMType1' || kind === '/TrueType' ? this.readSmall(dict, kind) : null;
  }

  private descriptor(owner: Dict, names: Dict[]): { settings: Dict; program: FontProgram; isTrueType: boolean } | null {
    const { objects } = this;
    const settings = objects.dict(owner['/FontDescriptor']);
    const key = FONT_FILES.find((name) => settings?.[name]);
    const data = key && objects.data(settings![key]);
    if (!settings || !data) return null;
    // These two lists are often wrong, and nobody needs them.
    delete settings['/CIDSet'];
    delete settings['/CharSet'];
    if (names.some((entry) => !isPlainName(objects.name(entry['/BaseFont'])))) for (const entry of names) entry['/BaseFont'] = '/OwnPDF-Font';
    settings['/FontName'] = objects.name(owner['/BaseFont']);
    const isTrueType = key === '/FontFile2';
    const isWhole = isTrueType || objects.name(objects.dict(settings[key])?.['/Subtype']) === '/OpenType';
    return { settings, program: key === '/FontFile' ? readType1(data) : isWhole ? readTrueType(data) : readCff(data), isTrueType };
  }

  private lettersOf(dict: Dict, usual: (code: number) => string | null): Font['letters'] {
    const data = this.objects.data(dict['/ToUnicode']);
    const map = data && readCodeMap(data);
    return (code) => map?.letters(code) ?? usual(code);
  }

  private readLarge(dict: Dict): Font | null {
    const { objects } = this;
    const inner = objects.dict(objects.list(dict['/DescendantFonts'])[0]);
    const map = this.codeMap(dict['/Encoding'], inner);
    const found = inner && this.descriptor(inner, [dict, inner]);
    if (!inner || !map || !found) return null;
    const { program } = found;
    inner['/Type'] = '/Font';
    let sign: (cid: number) => number | null = (cid) => (program.character ? program.character(cid) : cid);
    if (inner['/Subtype'] === '/CIDFontType2') {
      inner['/CIDToGIDMap'] ??= '/Identity';
      const places = objects.data(inner['/CIDToGIDMap']);
      if (places) sign = (cid) => ((places[cid * 2] ?? 0) << 8) | (places[cid * 2 + 1] ?? 0);
      else sign = (cid) => cid;
    }
    const widths = this.largeWidths(inner);
    const usual = objects.number(inner['/DW']) ?? 1000;
    const place = (code: number): number | null => {
      const cid = map.character(code);
      const at = cid ? sign(cid) : 0;
      return at !== null && at < program.signs ? at : 0;
    };
    return {
      codes: map.codes, sign: place, letters: this.lettersOf(dict, () => null),
      width: (code) => widths.get(map.character(code) ?? 0) ?? usual,
      real: (code) => program.width(place(code) ?? 0),
    };
  }

  private codeMap(value: Value | undefined, inner: Dict | null): CodeMap | null {
    const { objects } = this;
    if (value === '/Identity-H' || value === '/Identity-V') return PLAIN_MAP;
    const [data, settings] = [objects.data(value), objects.dict(value)];
    // The large maps with a public name are not part of the app.
    if (!data || !settings || settings['/UseCMap']) return null;
    const map = readCodeMap(data);
    const [own, other] = [objects.dict(settings['/CIDSystemInfo']), objects.dict(inner?.['/CIDSystemInfo'])];
    const same = ['/Registry', '/Ordering'].every((key) => objects.get(own?.[key]) === objects.get(other?.[key]));
    const upright = /\/WMode\s+1\b/.test(String.fromCharCode(...data.subarray(0, 4000))) === (objects.number(settings['/WMode']) === 1);
    return map.incomplete || !same || !upright ? null : map;
  }

  private largeWidths(inner: Dict): Map<number, number> {
    const { objects } = this;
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
  private encoding(dict: Dict, own: ((code: number) => string | null) | null): { base: string; names: Encoding; changed: string[] } {
    const { objects } = this;
    const value = objects.get(dict['/Encoding']);
    const base = typeof value === 'string' ? value : isDict(value) ? objects.name(value['/BaseEncoding']) : '';
    const start = ENCODINGS[base as keyof typeof ENCODINGS] as Encoding | undefined;
    const names = start ? [...start] : Array.from({ length: 256 }, (_, code) => own?.(code) ?? null);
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

  private readSmall(dict: Dict, kind: string): Font | null {
    const { objects } = this;
    const name = standardName(objects.name(dict['/BaseFont']));
    const free = name && !this.isHeld(dict) ? this.standard.get(name) : undefined;
    if (free) {
      // Without a font inside, a font with letters starts from the standard order.
      const order = free.order ?? ENCODINGS['/StandardEncoding'];
      if (free.order || !dict['/Encoding']) dict['/Encoding'] = { '/Type': '/Encoding', '/Differences': order.flatMap((entry, code) => (entry ? [code, `/${entry}`] : [])) };
      holdStandardFont(objects, dict, name!, free);
    }
    const found = this.descriptor(dict, [dict]);
    if (!found) return null;
    const { program, settings, isTrueType } = found;
    const { base, names, changed } = this.encoding(dict, null);
    let sign: ((code: number) => number | null) | null = (code) => (base || names[code] ? program.named?.(names[code] ?? '') : program.own?.(code)) ?? 0;
    if (isTrueType || !program.named) sign = this.trueTypeSign(dict, settings, program, base, names, changed);
    if (!sign) return null;
    const real = (code: number) => program.width(sign(code) ?? 0);
    if (!dict['/Widths']) {
      if (!free) return null;
      Object.assign(dict, { '/FirstChar': 0, '/LastChar': 255, '/Widths': Array.from({ length: 256 }, (_, code) => Math.round(real(code) ?? 0)) });
    }
    const [first, widths] = [objects.number(dict['/FirstChar']), objects.list(dict['/Widths'])];
    if (first === null || objects.number(dict['/LastChar']) !== first + widths.length - 1 || kind === '/MMType1') return null;
    return {
      codes: single, sign, real, width: (code) => objects.number(widths[code - first]) ?? objects.number(settings['/MissingWidth']) ?? 0,
      letters: this.lettersOf(dict, (code) => {
        const letter = letterOf(names[code] ?? '');
        return letter === null ? null : String.fromCodePoint(letter);
      }),
    };
  }

  /** A TrueType font finds its signs with its own maps. The standard has strict rules for them. */
  private trueTypeSign(dict: Dict, settings: Dict, { maps = [] }: FontProgram, base: string, names: Encoding, changed: string[]): ((code: number) => number) | null {
    const map = (platform: number, kind: number) => maps.find((entry) => entry.platform === platform && entry.kind === kind);
    const [letters, mac, symbols] = [map(3, 1), map(1, 0), map(3, 0)];
    const flags = this.objects.number(settings['/Flags']) ?? 0;
    if (base === '/WinAnsiEncoding' || base === '/MacRomanEncoding') {
      if (changed.length && (!letters || changed.some((name) => letterOf(name) === null))) return null;
      if (!letters && !mac) return null;
      // A font with a named order is a font with letters. Some programs say something else.
      settings['/Flags'] = (flags & ~SYMBOLIC) | LETTERS;
      const places = ENCODINGS['/MacRomanEncoding'];
      return (code) => {
        const name = names[code];
        return !name ? 0 : letters ? letters.sign(letterOf(name) ?? 0) : mac!.sign(places.indexOf(name));
      };
    }
    if (dict['/Encoding'] || (!symbols && maps.length !== 1)) return null;
    settings['/Flags'] = (flags & ~LETTERS) | SYMBOLIC;
    const only = symbols ?? maps[0]!;
    return (code) => [0, 0xf000, 0xf100, 0xf200].map((page) => only.sign(page + code)).find((sign) => sign > 0) ?? 0;
  }

  /** The letters of this font are small drawings. The drawing starts with its width. */
  private readDrawn(dict: Dict): Font | null {
    const { objects } = this;
    const { names } = this.encoding(dict, null);
    const [drawings, first, widths] = [objects.dict(dict['/CharProcs']), objects.number(dict['/FirstChar']), objects.list(dict['/Widths'])];
    if (!drawings || first === null) return null;
    const drawing = (code: number): Value | undefined => (names[code] ? drawings[`/${names[code]}`] : undefined);
    return {
      codes: single, sign: (code) => (isReference(drawing(code)) ? 1 : 0), width: (code) => objects.number(widths[code - first]),
      real: (code) => {
        const data = objects.data(drawing(code));
        return data ? usageOf(data).width : null;
      },
      letters: this.lettersOf(dict, (code) => {
        const letter = letterOf(names[code] ?? '');
        return letter === null ? null : String.fromCodePoint(letter);
      }),
    };
  }
}
