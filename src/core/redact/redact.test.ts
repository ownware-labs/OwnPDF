import { describe, expect, it } from 'vitest';
import { PdfObjects, type Dict } from '../archive/objects.ts';
import { hiddenLayers } from '../content/layers.ts';
import type { Area } from '../layout/page.ts';
import type { QpdfJson } from '../qpdfArgs.ts';
import { cover, hasSigns } from './look.ts';
import { packPixels, paintHoles, pictureKind } from './picture.ts';
import { redact } from './redact.ts';

const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const read = (data: Uint8Array | null) => (data ? new TextDecoder('latin1').decode(data).replace(/\s+/g, ' ').trim() : null);
const FONT: Dict = { '/Type': '/Font', '/Subtype': '/TrueType', '/BaseFont': '/Own', '/Encoding': '/WinAnsiEncoding', '/FirstChar': 32, '/LastChar': 126, '/Widths': Array.from({ length: 95 }, () => 500) };

/** Page 1 is object 3, its content is object 4, and object 5 is a font. */
function build(content: string, { page = {}, root = {}, more = {} }: { page?: Dict; root?: Dict; more?: Record<string, [Dict, string?]> } = {}): PdfObjects {
  const all: Record<string, [Dict, string?]> = {
    '1 0 R': [{ '/Type': '/Catalog', '/Pages': '2 0 R', ...root }], '2 0 R': [{ '/Type': '/Pages', '/Kids': ['3 0 R'], '/Count': 1, '/PieceInfo': 'u:x' }],
    '3 0 R': [{ '/Type': '/Page', '/Parent': '2 0 R', '/MediaBox': [0, 0, 200, 100], '/Contents': '4 0 R', '/Resources': { '/Font': { '/F': '5 0 R' } }, ...page }], '4 0 R': [{}, content], '5 0 R': [FONT], '9 0 R': [{ '/Title': 'u:Secret' }], ...more,
  };
  const objects = Object.fromEntries(Object.entries(all).map(([ref, [dict, data]]) => [`obj:${ref}`, data === undefined ? { value: dict } : { stream: { dict } }]));
  const streams = new Map(Object.entries(all).flatMap(([ref, [, data]]) => (data === undefined ? [] : [[ref, bytes(data)] as const])));
  return new PdfObjects({ qpdf: [{ maxobjectid: 90 }, { ...objects, trailer: { value: { '/Root': '1 0 R', '/Info': '9 0 R' } } }] } as unknown as QpdfJson, streams);
}
const run = (objects: PdfObjects, areas: Area[], keepBookmarks = false) => redact(objects, ['3 0 R'], { areas: new Map([[1, areas]]), drawn: new Set(), keepBookmarks, standard: new Map() });
const content = (objects: PdfObjects) => read(objects.data(objects.dict('3 0 R')!['/Contents']));
const TEXT = 'BT /F 10 Tf 10 50 Td (abcdef) Tj ET';
/** Around "cd", which stands 20 to 30 points from the left and 50 from the lower edge. */
const CD: Area = { x: 21, y: 42, right: 29, bottom: 52 };

describe('the page', () => {
  it('loses the letters in the area, counted from the upper left corner', () => {
    const objects = build(TEXT);
    const { faults, gone } = run(objects, [CD]);
    expect([content(objects), faults]).toEqual(['BT /F 10 Tf 10 50 Td [<6162> -1000 <6566>] TJ ET', []]);
    expect(gone.get(1)!.map(({ x, right }) => [x, right])).toEqual([[20, 25], [25, 30]]);
  });
  it.each([
    [90, { x: 48, y: 21, right: 58, bottom: 29 }], [180, { x: 171, y: 48, right: 179, bottom: 58 }], [270, { x: 48, y: 171, right: 58, bottom: 179 }],
  ])('is right when it is turned by %i', (turn, area) => {
    // The page is 200 by 100 before the turn.
    const objects = build(TEXT, { page: { '/Rotate': turn } });
    const { gone } = run(objects, [area]);
    expect(content(objects)).toBe('BT /F 10 Tf 10 50 Td [<6162> -1000 <6566>] TJ ET');
    expect(gone.get(1)).toHaveLength(2);
  });
  it('becomes as large as the part that a reader shows', () => {
    const objects = build(`${TEXT} BT /F 10 Tf 150 50 Td (xy) Tj ET`, { page: { '/CropBox': [0, 0, 100, 100], '/TrimBox': [0, 0, 150, 100], '/Thumb': '9 0 R', '/PieceInfo': {} } });
    run(objects, []);
    expect(content(objects)).toContain('[-1000] TJ');
    expect(Object.keys(objects.dict('3 0 R')!).sort()).toEqual(['/Contents', '/MediaBox', '/Parent', '/Resources', '/Type']);
    expect(objects.dict('3 0 R')!['/MediaBox']).toEqual([0, 0, 100, 100]);
  });
  it('loses text that nobody can see, but not the text of a scan', () => {
    const text = 'BT /F 10 Tf 3 Tr 10 50 Td (ab) Tj 100 0 Td (cd) Tj ET q 50 0 0 50 0 30 cm /P Do Q';
    const objects = build(text, { page: { '/Resources': { '/Font': { '/F': '5 0 R' }, '/XObject': { '/P': '7 0 R' } } }, more: { '7 0 R': [{ '/Subtype': '/Image' }, ''] } });
    run(objects, []);
    expect(content(objects)).toBe(text.replace('(cd) Tj', '[-1000] TJ'));
  });
  it('keeps only the resources that it uses', () => {
    const objects = build('BT /F 10 Tf 10 50 Td (cd) Tj /G 10 Tf (x) Tj ET /P Do', {
      page: { '/Resources': { '/Font': { '/F': '5 0 R', '/G': '5 0 R', '/Old': '5 0 R' }, '/XObject': { '/P': '6 0 R', '/Secret': '7 0 R' } } },
      more: { '6 0 R': [{ '/Subtype': '/Form', '/Resources': { '/XObject': { '/Secret': '7 0 R' } }, '/PieceInfo': {} }, '0 0 5 5 re f'], '7 0 R': [{ '/Subtype': '/Image' }, ''] },
    });
    run(objects, [{ x: 11, y: 42, right: 19, bottom: 52 }]);
    const resources = objects.dict('3 0 R')!['/Resources'] as Record<string, Dict>;
    expect(Object.keys(resources['/Font']!)).toEqual(['/F', '/G']);
    expect(objects.dict(resources['/Font']!['/F'])!['/BaseFont']).toBe('/Helvetica');
    expect(resources['/Font']!['/G']).toBe('5 0 R');
    expect(Object.keys(resources['/XObject']!)).toEqual(['/P']);
    expect(objects.dict('6 0 R')).toEqual({ '/Subtype': '/Form', '/Resources': {} });
  });
  it('keeps a link only outside the areas, and gives it a place without a name', () => {
    const link = (rect: number[], rest: Dict): Dict => ({ '/Subtype': '/Link', '/Rect': rect, '/Contents': 'u:Secret', ...rest });
    const objects = build(TEXT, {
      root: { '/Names': { '/Dests': { '/Names': ['u:Secret chapter', ['3 0 R', '/Fit']] } } },
      page: { '/Annots': [link([20, 48, 30, 58], { '/A': { '/S': '/URI', '/URI': 'u:x' } }), link([100, 48, 130, 58], { '/A': { '/S': '/GoTo', '/D': 'u:Secret chapter' } }), link([100, 0, 130, 9], { '/A': { '/S': '/JavaScript' } }), { '/Subtype': '/Text', '/Rect': [150, 0, 160, 9] }] },
    });
    run(objects, [CD]);
    expect(objects.dict('3 0 R')!['/Annots']).toEqual([{ '/Subtype': '/Link', '/Rect': [100, 48, 130, 58], '/Dest': ['3 0 R', '/Fit'] }]);
  });
});

describe('the file', () => {
  const root: Dict = { '/Outlines': '7 0 R', '/StructTreeRoot': '5 0 R', '/OpenAction': {}, '/AcroForm': {}, '/Lang': 'u:en', '/Metadata': '5 0 R', '/PageMode': '/UseOutlines', '/Names': { '/EmbeddedFiles': {} } };
  const more: Record<string, [Dict]> = { '7 0 R': [{ '/First': '8 0 R', '/Last': '8 0 R', '/Count': 1 }], '8 0 R': [{ '/Title': 'u:Secret', '/Dest': ['3 0 R', '/Fit'], '/SE': '5 0 R' }] };
  it('says nothing about itself', () => {
    const objects = build(TEXT, { root, more });
    run(objects, []);
    expect([objects.dict('1 0 R'), objects.dict('2 0 R'), objects.dict('9 0 R')]).toEqual([{ '/Type': '/Catalog', '/Pages': '2 0 R', '/Lang': 'u:en' }, { '/Type': '/Pages', '/Kids': ['3 0 R'], '/Count': 1 }, {}]);
  });
  it('keeps its bookmarks when the user wants them', () => {
    const objects = build(TEXT, { root, more });
    run(objects, [], true);
    expect(objects.dict('1 0 R')!['/Outlines']).toBe('7 0 R');
    expect(objects.dict('8 0 R')).toEqual({ '/Title': 'u:Secret', '/Dest': ['3 0 R', '/Fit'] });
  });
});

describe('layers', () => {
  const objects = build('', { root: { '/OCProperties': { '/D': { '/OFF': ['7 0 R'] } } }, more: { '6 0 R': [{ '/Type': '/OCG' }], '7 0 R': [{ '/Type': '/OCG' }], '8 0 R': [{ '/Type': '/OCMD', '/OCGs': ['6 0 R', '7 0 R'] }] } });
  const isOff = hiddenLayers(objects, '1 0 R');
  it('are off, on or a mix of both', () => {
    expect(['6 0 R', '7 0 R', '8 0 R', undefined].map(isOff)).toEqual([false, true, false, false]);
    expect(isOff({ '/Type': '/OCMD', '/OCGs': ['6 0 R', '7 0 R'], '/P': '/AllOn' })).toBe(true);
    expect(isOff({ '/Type': '/OCMD', '/VE': ['/Not', '7 0 R'] })).toBe(false);
    expect(isOff({ '/Type': '/OCMD', '/VE': ['/And', '6 0 R', ['/Not', '6 0 R']] })).toBe(true);
  });
});

describe('the pixels of a picture', () => {
  const picture = (width: number, height: number, value = 200) => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(value) });
  const dark = ({ width, height, data }: ReturnType<typeof picture>) => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => (data[(y * width + x) * 4] ? '.' : '#')).join(''));
  it('are gone in the hole, and one more on each side', () => {
    const image = picture(8, 6);
    // From 0.5 to 0.75 across, and the lower half.
    paintHoles(image, [[[0.5, 0], [0.75, 0], [0.75, 0.5], [0.5, 0.5]]], [0, 0, 0]);
    expect(dark(image)).toEqual(['........', '........', '...####.', '...####.', '...####.', '...####.']);
  });
  it('are gone in a turned hole', () => {
    const image = picture(9, 9);
    paintHoles(image, [[[0.5, 0.1], [0.9, 0.5], [0.5, 0.9], [0.1, 0.5]]], [0, 0, 0]);
    expect(dark(image)[4]).toBe('#########');
    expect(dark(image)[0]!.split('#').length - 1).toBeLessThan(8);
  });
  it('are stored in the smallest form that loses nothing', () => {
    expect(packPixels(picture(9, 2, 255))).toEqual({ data: Uint8Array.of(255, 128, 255, 128), bits: 1, space: '/DeviceGray' });
    expect(packPixels(picture(2, 1, 7))).toEqual({ data: Uint8Array.of(7, 7), bits: 8, space: '/DeviceGray' });
    expect(packPixels({ width: 1, height: 1, data: Uint8ClampedArray.of(1, 2, 3, 255) })).toEqual({ data: Uint8Array.of(1, 2, 3), bits: 8, space: '/DeviceRGB' });
  });
  it('stay as they are when a new picture cannot do the same', () => {
    const objects = build('');
    expect(pictureKind(objects, { '/Mask': [0, 0] })).toBe(null);
    expect(pictureKind(objects, { '/Filter': ['/FlateDecode', '/DCTDecode'] })).toEqual({ stencil: false, photo: true, mask: null });
    expect(pictureKind(objects, { '/ImageMask': true, '/SMask': '4 0 R' })).toEqual({ stencil: true, photo: false, mask: { key: '/SMask', ref: '4 0 R' } });
  });
});

describe('a look at an area', () => {
  const page = () => ({ width: 100, height: 100, data: new Uint8ClampedArray(40_000).fill(255) });
  const all: Area = { x: 0, y: 0, right: 50, bottom: 50 };
  it('sees letters, but lets lines and colors be', () => {
    const [text, lines] = [page(), page()];
    for (let row = 10; row < 90; row += 10) for (let x = 10; x < 80; x += 6) cover(text, [{ x, y: row, right: x + 3, bottom: row + 5 }], 1, '#000000');
    for (let row = 10; row < 90; row += 10) cover(lines, [{ x: 0, y: row, right: 100, bottom: row + 1 }], 1, '#000000');
    cover(lines, [{ x: 40, y: 0, right: 42, bottom: 100 }], 1, '#336699');
    expect([hasSigns(text, all, 2), hasSigns(lines, all, 2)]).toEqual([true, false]);
  });
});
