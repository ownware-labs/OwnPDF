import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readCff } from './cff.ts';
import { withWidths } from './cffWidths.ts';
import { readCodeMap } from './cmap.ts';
import { ENCODINGS, letterOf } from './names.ts';
import { readTrueType } from './trueType.ts';
import { readType1 } from './type1.ts';

const file = (path: string) => new Uint8Array(readFileSync(new URL(`../../../node_modules/${path}`, import.meta.url)));
const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));

describe('a CFF font', () => {
  const serif = file('pdfjs-dist/standard_fonts/FoxitSerif.pfb');
  it('knows its signs by name, with their widths', () => {
    const font = readCff(serif);
    expect(['A', 'space', 'i', 'W'].map((name) => Math.round(font.width(font.named!(name)!)!))).toEqual([722, 250, 278, 944]);
    expect(font.named!('no-such-sign')).toBeNull();
  });
  it('gets other widths and keeps everything else, also a sign that shares its start with others', () => {
    const [before, after] = [readCff(serif), readCff(withWidths(serif, { space: 701, one: 281, A: 5 })!)];
    expect(after.signs).toBe(before.signs);
    for (let sign = 0; sign < before.signs; sign += 1) {
      const wanted = sign === before.named!('space') ? 701 : sign === before.named!('one') ? 281 : before.width(sign)!;
      expect(after.width(sign)).toBeCloseTo(wanted, 6);
    }
  });
  it('finds the signs of a large font by number', () => {
    const font = readTrueType(file('@embedpdf/fonts-sc/fonts/NotoSansHans-Regular.otf'));
    const letters = font.maps!.find(({ platform, kind }) => platform === 3 && (kind === 1 || kind === 10))!;
    expect(font.width(letters.sign('中'.codePointAt(0)!))).toBe(1000);
    expect(font.width(letters.sign('i'.codePointAt(0)!))).toBeLessThan(400);
    expect(font.character!(0)).toBe(0);
  });
  it('refuses a cut file', () => {
    expect(() => readCff(serif.subarray(0, 900))).toThrow(RangeError);
  });
});

describe('a TrueType font', () => {
  const sans = file('pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf');
  it('finds signs with its maps', () => {
    const font = readTrueType(sans);
    const letters = font.maps!.find(({ platform, kind }) => platform === 3 && kind === 1)!;
    expect([...'Ai W'].map((letter) => Math.round(font.width(letters.sign(letter.charCodeAt(0)))!))).toEqual([667, 222, 278, 944]);
    expect(letters.sign(0xe123)).toBe(0);
    expect(font.width(font.signs)).toBeNull();
  });
  it('refuses a cut file', () => {
    expect(() => readTrueType(sans.subarray(0, 40))).toThrow(RangeError);
  });
});

/** Hides bytes in the way of the first PostScript fonts. */
function hide(data: Uint8Array, key: number): Uint8Array {
  let state = key;
  return Uint8Array.from([0, 0, 0, 0, ...data], (byte) => {
    const out = byte ^ (state >> 8);
    state = ((out + state) * 52_845 + 22_719) & 0xffff;
    return out;
  });
}
const text = (data: Uint8Array) => String.fromCharCode(...data);
/** "0 600 hsbw endchar" and "0 1200 2 div hsbw endchar" */
const SHAPES = { '.notdef': [139, 248, 236, 13, 14], A: [139, 248, 236, 13, 14], half: [139, 255, 0, 0, 4, 176, 141, 12, 12, 13, 14] };

describe('a Type 1 font', () => {
  const head = '%!PS-AdobeFont-1.0: Tiny\n/FontMatrix [0.001 0 0 0.001 0 0] readonly def\n/Encoding 256 array\n0 1 255 {1 index exch /.notdef put} for\ndup 65 /A put\ndup 66 /half put\nreadonly def\ncurrentfile eexec\n';
  const shapes = Object.entries(SHAPES).map(([name, shape]) => { const hidden = text(hide(Uint8Array.from(shape), 4330)); return `/${name} ${hidden.length} RD ${hidden} ND\n`; }).join('');
  const inner = hide(bytes(`dup /Private 8 dict dup begin\n/CharStrings 3 dict dup begin\n${shapes}end\n`), 55_665);
  const check = (data: Uint8Array) => {
    const font = readType1(data);
    expect(font.signs).toBe(3);
    expect([font.own!(65), font.own!(66), font.own!(67)]).toEqual([1, 2, null]);
    expect([font.width(1), font.width(2), font.width(3)]).toEqual([600, 600, null]);
  };
  it('is read from bytes', () => check(bytes(head + text(inner))));
  it('is read from digits', () => check(bytes(head + [...inner].map((byte) => byte.toString(16).padStart(2, '0')).join('').replace(/.{64}/g, '$&\n'))));
  it('is read from a file for Windows', () => {
    const part = (kind: number, data: Uint8Array) => [128, kind, data.length & 255, data.length >> 8, 0, 0, ...data];
    check(Uint8Array.from([...part(1, bytes(head)), ...part(2, inner), 128, 3]));
  });
});

describe('a map of codes', () => {
  it('cuts a text into codes of one and two bytes', () => {
    const map = readCodeMap(bytes('2 begincodespacerange <00> <7f> <8140> <fefe> endcodespacerange 1 begincidrange <8140> <8150> 500 endcidrange 1 begincidchar <41> 7 endcidchar'));
    expect(map.codes('A\x81\x42B')).toEqual([0x41, 0x8142, 0x42]);
    expect([map.character(0x41), map.character(0x8142), map.character(0x42)]).toEqual([7, 502, null]);
  });
  it('gives letters, also more than one for a code', () => {
    const map = readCodeMap(bytes('1 beginbfchar <01> <00660069> endbfchar 2 beginbfrange <10> <12> <0041> <20> <21> [<4E2D> <D83DDE00>] endbfrange'));
    expect([1, 0x11, 0x20, 0x21, 0x30].map(map.letters)).toEqual(['fi', 'B', '中', '😀', null]);
  });
  it('says when it needs another map', () => {
    expect(readCodeMap(bytes('/GBK-EUC-H usecmap')).incomplete).toBe(true);
  });
});

describe('names of letters', () => {
  it('knows the usual names and the two forms with a number', () => {
    expect(['A', 'eacute', 'Euro', 'uni4E2D', 'u1F600'].map(letterOf)).toEqual([65, 0xe9, 0x20ac, 0x4e2d, 0x1f600]);
    expect(letterOf('no-such-sign')).toBeNull();
  });
  it('has the standard orders', () => {
    const mac = new TextDecoder('macintosh');
    // The two signs that differ are the currency sign and the hard space.
    const differ = ENCODINGS['/MacRomanEncoding'].flatMap((name, code) => (name && letterOf(name) !== mac.decode(Uint8Array.of(code)).charCodeAt(0) ? [code] : []));
    expect(differ).toEqual([0xca, 0xdb]);
    expect([ENCODINGS['/WinAnsiEncoding'][0x80], ENCODINGS['/MacRomanEncoding'][0x8e], ENCODINGS['/StandardEncoding'][0x27]]).toEqual(['Euro', 'eacute', 'quoteright']);
  });
});
