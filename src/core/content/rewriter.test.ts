import { describe, expect, it } from 'vitest';
import { PdfObjects, type Dict } from '../archive/objects.ts';
import type { QpdfJson } from '../qpdfArgs.ts';
import { touches, without } from './areas.ts';
import type { Area } from '../layout/page.ts';
import { Rewriter, type Rules } from './rewriter.ts';

const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const read = (data: Uint8Array) => Array.from(data, (code) => String.fromCharCode(code)).join('').replace(/\s+/g, ' ').trim();
/** Every letter is half as wide as it is high. */
const FONT: Dict = { '/Type': '/Font', '/Subtype': '/TrueType', '/BaseFont': '/Own', '/Encoding': '/WinAnsiEncoding', '/FirstChar': 32, '/LastChar': 126, '/Widths': Array.from({ length: 95 }, () => 500) };
const LARGE: Dict = { '/Type': '/Font', '/Subtype': '/Type0', '/BaseFont': '/Wide', '/Encoding': '/Identity-H', '/DescendantFonts': [{ '/Subtype': '/CIDFontType2', '/DW': 1000, '/W': [1, [500, 250]] }] };

function setUp(more: Record<string, [Dict, string?]> = {}): PdfObjects {
  const all: Record<string, [Dict, string?]> = { '5 0 R': [FONT], '6 0 R': [LARGE], ...more };
  const objects = Object.fromEntries(Object.entries(all).map(([ref, [dict, data]]) => [`obj:${ref}`, data === undefined ? { value: dict } : { stream: { dict } }]));
  const streams = new Map(Object.entries(all).flatMap(([ref, [, data]]) => (data === undefined ? [] : [[ref, bytes(data)] as const])));
  return new PdfObjects({ qpdf: [{ maxobjectid: 90 }, objects] } as unknown as QpdfJson, streams);
}
const RESOURCES: Dict = { '/Font': { '/F': '5 0 R', '/W': '6 0 R' } };
const hole = (x: number, y: number, right: number, bottom: number): Area => ({ x, y, right, bottom });

function run(content: string, holes: Area[], { objects = setUp(), resources = RESOURCES, isOff = () => false, ...more }: Partial<Rules> & { objects?: PdfObjects; resources?: Dict } = {}) {
  const rules: Rules = { holes, isOff, standard: new Map(), ...more };
  const result = new Rewriter(objects, rules).page(bytes(content), resources);
  return { ...result, text: read(result.content), gone: result.removed.map(({ letters }) => letters).join(''), objects };
}

describe('text', () => {
  it('leaves a gap as wide as the removed letters', () => {
    // Each letter is 5 points wide. "cd" stands from 10 to 20.
    const { text, gone, changed, fault } = run('BT /F 10 Tf (abcdef) Tj ET', [hole(11, 0, 19, 5)]);
    expect([text, gone, changed, fault]).toEqual(['BT /F 10 Tf [<6162> -1000 <6566>] TJ ET', 'cd', true, false]);
  });
  it('copies a page as it is when nothing goes away', () => {
    const page = 'q  1 0 0 1 5 5 cm % note\nBT /F 10 Tf [(ab)-20(c)] TJ ET Q';
    const { content, changed } = run(page, [hole(400, 400, 500, 500)]);
    expect([Array.from(content), changed]).toEqual([Array.from(bytes(page)), false]);
  });
  it('counts the spaces between letters and words, and keeps the other gaps', () => {
    expect(run('BT /F 10 Tf 1 Tc 2 Tw [(a b) 100 (c)] TJ ET', [hole(7, 0, 13, 5)]).text).toBe('BT /F 10 Tf 1 Tc 2 Tw [<61> -800 <62> 100 <63>] TJ ET');
  });
  it('writes the settings of the short commands', () => {
    expect(run("BT /F 10 Tf 12 TL (a) ' ET", [hole(0, -12, 5, -5)]).text).toBe('BT /F 10 Tf 12 TL T* [-500] TJ ET');
    expect(run('BT /F 10 Tf 12 TL 3 1 (a b) " ET', [hole(0, -12, 5, -5)]).text).toBe('BT /F 10 Tf 12 TL 3 Tw 1 Tc T* [-600 <2062>] TJ ET');
  });
  it('follows turned, moved and stretched text', () => {
    expect(run('BT 0 1 -1 0 100 100 Tm /F 10 Tf (abc) Tj ET', [hole(94, 105.5, 99, 109)]).gone).toBe('b');
    expect(run('2 0 0 2 0 0 cm BT /F 10 Tf 50 Tz 10 20 Td (abc) Tj ET', [hole(25.5, 41, 29, 45)]).gone).toBe('b');
    expect(run('q 1 0 0 1 50 0 cm Q BT /F 10 Tf (abc) Tj ET', [hole(5.5, 0, 9.5, 5)]).gone).toBe('b');
  });
  it('knows the letters of a font with two bytes for each letter', () => {
    const { text } = run('BT /W 10 Tf <000100020003> Tj ET', [hole(5.5, 0, 7, 5)]);
    expect(text).toBe('BT /W 10 Tf [<0001> -250 <0003>] TJ ET');
  });
  it('says so when it cannot know the place of a letter', () => {
    const resources: Dict = { '/Font': { '/F': { ...LARGE, '/Encoding': '/GBK-EUC-H' } } };
    expect(run('BT /F 10 Tf (ab) Tj ET', [hole(100, 0, 110, 5)], { resources }).fault).toBe(true);
    expect(run('BT /F 10 Tf (ab) Tj ET', [hole(100, 50, 110, 60)], { resources }).fault).toBe(false);
  });
  it('takes the spoken words away and keeps the number of the part', () => {
    expect(run('/Span <</MCID 3 /ActualText (secret)>> BDC EMC', []).text).toBe('/Span <</MCID 3>> BDC EMC');
    expect(run('/Span <</Alt (secret)>> BDC EMC', []).text).toBe('/Span BMC EMC');
    expect(run('/Span <</MCID 3>> BDC EMC', []).changed).toBe(false);
  });
});

describe('groups', () => {
  const FORM: Dict = { '/Type': '/XObject', '/Subtype': '/Form', '/BBox': [0, 0, 100, 20], '/Resources': RESOURCES };
  it('gives a changed group its own copy, so that other places keep the old one', () => {
    const objects = setUp({ '7 0 R': [FORM, 'BT /F 10 Tf (abc) Tj ET'] });
    const resources: Dict = { '/XObject': { '/X': '7 0 R' } };
    const { text, resources: own } = run('/X Do 1 0 0 1 0 100 cm /X Do', [hole(0, 100, 4, 105)], { objects, resources });
    expect(text).toBe('/X Do 1 0 0 1 0 100 cm /OwnPDF1 Do');
    const list = own['/XObject'] as Dict;
    expect(list['/X']).toBe('7 0 R');
    expect(read(objects.data(list['/OwnPDF1'])!)).toBe('BT /F 10 Tf [-500 <6263>] TJ ET');
    expect(resources['/XObject']).toEqual({ '/X': '7 0 R' });
  });
  it('does not run forever when a group holds itself', () => {
    const objects = setUp({ '7 0 R': [{ ...FORM, '/Resources': { '/XObject': { '/X': '7 0 R' } } }, '/X Do'] });
    expect(run('/X Do', [hole(0, 0, 5, 5)], { objects, resources: { '/XObject': { '/X': '7 0 R' } } }).fault).toBe(true);
  });
  it('takes away layers that are off, with all parts inside them', () => {
    const resources: Dict = { ...RESOURCES, '/Properties': { '/L': '8 0 R' }, '/XObject': { '/P': '9 0 R' } };
    const objects = setUp({ '8 0 R': [{ '/Type': '/OCG' }], '9 0 R': [{ '/Subtype': '/Image' }, ''] });
    const { text, gone } = run('/OC /L BDC /P Do /Span BMC BT /F 10 Tf (ab) Tj ET EMC 0 0 5 5 re f EMC /P Do', [], { objects, resources, isOff: (layer) => layer === '8 0 R' });
    expect(text).toBe('/OC /L BDC /Span BMC BT /F 10 Tf [-1000] TJ ET EMC 0 0 5 5 re n EMC /P Do');
    expect(gone).toBe('ab');
  });
});

describe('shapes', () => {
  it('takes a shape away that lies in the area', () => {
    expect(run('1 0 0 rg 10 10 m 20 10 20 20 10 20 c f', [hole(5, 5, 30, 30)]).text).toBe('1 0 0 rg');
  });
  it('cuts a box and keeps the parts outside', () => {
    expect(run('0 0 30 10 re f', [hole(20, -5, 40, 20)]).text).toBe('0 0 m 20 0 l 20 10 l 0 10 l h f');
    expect(run('0 0 30 10 re f', [hole(-5, -5, 10, 5)]).text).toBe('0 5 m 30 5 l 30 10 l 0 10 l h 10 0 m 30 0 l 30 5 l 10 5 l h f');
  });
  it('cuts a level line, also in a moved space', () => {
    expect(run('0 5 m 30 5 l S', [hole(-1, 0, 20, 10)]).text).toBe('20 5 m 30 5 l S');
    expect(run('2 0 0 2 0 0 cm 0 5 m 30 5 l S', [hole(-1, 0, 20, 20)]).text).toBe('2 0 0 2 0 0 cm 10 5 m 30 5 l S');
  });
  it('lets a shape stay that only passes through', () => {
    for (const page of ['0 5 m 30 5 l S', '0 0 m 30 0 l 30 30 l 0 30 l h f', '0 0 m 0 40 40 40 40 0 c S']) expect(run(page, [hole(10, 1, 20, 9)])).toMatchObject({ changed: false, fault: false });
  });
  it('says so when it cannot cut a shape', () => {
    expect(run('0 0 m 15 5 l 30 20 l S', [hole(10, 0, 20, 10)]).fault).toBe(true);
    expect(run('/Pattern cs /P scn 0 0 50 50 re f', [hole(10, 10, 20, 20)], { resources: { '/Pattern': { '/P': { '/PatternType': 1 } } } }).fault).toBe(true);
    expect(run('/Pattern cs /P scn 0 0 50 50 re f', [hole(10, 10, 20, 20)], { resources: { '/Pattern': { '/P': { '/PatternType': 2 } } } }).fault).toBe(false);
  });
  it('takes single shapes out of a drawing with many of them', () => {
    expect(run('0 0 m 1 5 3 5 4 0 c h 50 50 m 51 55 53 55 54 50 c h f', [hole(-1, -1, 10, 10)]).text).toBe('50 50 m 51 55 53 55 54 50 c h f');
  });
  it('keeps a clip shut when its shape goes away', () => {
    expect(run('10 10 5 5 re W n', [hole(5, 5, 30, 30)]).text).toBe('0 0 0 0 re W n');
  });
});

describe('pictures', () => {
  const resources: Dict = { '/XObject': { '/P': '9 0 R' } };
  const objects = () => setUp({ '9 0 R': [{ '/Subtype': '/Image', '/Width': 10, '/Height': 10 }, ''] });
  it('takes a picture away that lies in the area', () => {
    expect(run('q 10 0 0 10 5 5 cm /P Do Q', [hole(0, 0, 20, 20)], { objects: objects(), resources }).text).toBe('q 10 0 0 10 5 5 cm Q');
  });
  it('asks for a copy with holes', () => {
    const { text, pictures } = run('100 0 0 50 100 100 cm /P Do', [hole(150, 100, 250, 125)], { objects: objects(), resources });
    expect(text).toBe('100 0 0 50 100 100 cm /OwnPDF1 Do');
    expect(pictures).toEqual([{ from: '9 0 R', to: '91 0 R', holes: [[[0.5, 0], [1.5, 0], [1.5, 0.5], [0.5, 0.5]]], around: [{ x: 120, y: 85, right: 280, bottom: 140 }] }]);
  });
  it('cannot change a part of an inline picture', () => {
    const page = '10 0 0 10 0 0 cm BI /W 1 /H 1 /BPC 8 /CS /G ID x EI';
    expect(run(page, [hole(5, 5, 20, 20)]).fault).toBe(true);
    expect(run(page, [hole(-5, -5, 20, 20)]).text).toBe('10 0 0 10 0 0 cm');
  });
});

describe('the part of the page that nobody sees', () => {
  const visible = hole(0, 0, 100, 100);
  it('goes away, also without an area', () => {
    expect(run('BT /F 10 Tf 90 50 Td (abcd) Tj ET', [], { visible }).gone).toBe('cd');
    expect(run('200 200 10 10 re f 50 50 10 10 re f', [], { visible }).text).toBe('50 50 10 10 re f');
    expect(run('0 -8 100 0 re f', [], { visible }).changed).toBe(false);
  });
  it('goes away in a picture, but a small edge for the printer stays', () => {
    const [objects, resources] = [setUp({ '9 0 R': [{ '/Subtype': '/Image' }, ''] }), { '/XObject': { '/P': '9 0 R' } }];
    expect(run('110 0 0 110 -5 -5 cm /P Do', [], { objects, resources, visible }).changed).toBe(false);
    expect(run('200 0 0 100 0 0 cm /P Do', [], { objects, resources, visible }).pictures[0]!.holes.map((quad) => quad[0][0])).toEqual([0.5]);
    expect(run('50 0 0 50 100 0 cm /P Do', [], { objects, resources, visible }).text).toBe('50 0 0 50 100 0 cm');
  });
});

describe('areas', () => {
  it('sees when a turned letter lies beside the area', () => {
    const letter = [[10, 0], [20, 10], [10, 20], [0, 10]] as const;
    expect(touches(letter, { x: 0, y: 0, right: 4, bottom: 4 })).toBe(false);
    expect(touches(letter, { x: 0, y: 0, right: 8, bottom: 8 })).toBe(true);
  });
  it('cuts a hole out of a box without two parts on the same place', () => {
    const parts = without({ x: 0, y: 0, right: 10, bottom: 10 }, { x: 2, y: 2, right: 6, bottom: 12 });
    expect(parts.reduce((sum, { x, y, right, bottom }) => sum + (right - x) * (bottom - y), 0)).toBe(100 - 4 * 8);
  });
});
