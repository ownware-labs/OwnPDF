import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readCff } from '../fonts/cff.ts';
import type { QpdfJson } from '../qpdfArgs.ts';
import { toArchive } from './archive.ts';
import { cleanPage, cleanRoot, hasGoodSize, keepNotes } from './clean.ts';
import { Colors, isGoodProfile } from './colors.ts';
import { isPlainJpx } from './jpx.ts';
import type { Level } from './level.ts';
import { PdfObjects, type Dict } from './objects.ts';
import { STEPS, printProfile, screenProfile } from './profiles.ts';
import { standardName, type StandardFont, type StandardName } from './standardFonts.ts';
import { aboutOf, archiveInfo, archiveXmp, isoDate } from './xmp.ts';

const NOW = '2026-03-04T10:15:00Z';
const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const serif = new Uint8Array(readFileSync(new URL('../../../node_modules/pdfjs-dist/standard_fonts/FoxitSerif.pfb', import.meta.url)));
const standard = new Map<StandardName, StandardFont>([['Times-Roman', { data: serif, program: readCff(serif), order: null }]]);
const [screen, print] = [screenProfile(), printProfile(new Uint8Array(STEPS ** 4 * 3).fill(128))];

/** Builds the objects of a file. Page 1 is object 3, and its content is object 4. */
function build(content: string, resources: Dict, more: Record<string, Dict> = {}, root: Dict = {}, page: Dict = {}, data: Record<string, Uint8Array> = {}): PdfObjects {
  const entries: Record<string, Dict> = {
    '1 0 R': { '/Type': '/Catalog', '/Pages': '2 0 R', ...root }, '2 0 R': { '/Type': '/Pages', '/Kids': ['3 0 R'], '/Count': 1 },
    '3 0 R': { '/Type': '/Page', '/Parent': '2 0 R', '/MediaBox': [0, 0, 595, 842], '/Contents': '4 0 R', '/Resources': resources, ...page }, '4 0 R': {}, ...more,
  };
  const streams = new Map(Object.entries({ '4 0 R': bytes(content), ...data }));
  const objects = Object.fromEntries(Object.entries(entries).map(([ref, value]) => [`obj:${ref}`, streams.has(ref) ? { stream: { dict: value } } : { value }]));
  return new PdfObjects({ qpdf: [{ maxobjectid: 90 }, { ...objects, trailer: { value: { '/Root': '1 0 R', '/Info': '9 0 R' } }, 'obj:9 0 R': { value: { '/Title': 'u:Plan', '/Odd': 'u:x' } } }] } as unknown as QpdfJson, streams);
}
const run = (objects: PdfObjects, level: Level = '2b') => toArchive(objects, ['3 0 R'], { level, now: NOW, standard, screen, print });
const times: Dict = { '/Type': '/Font', '/Subtype': '/Type1', '/BaseFont': '/Times-Roman' };

describe('the font check', () => {
  it('puts a free font into the file for a standard font', () => {
    const objects = build('BT /F 12 Tf (Hello) Tj ET', { '/Font': { '/F': '5 0 R' } }, { '5 0 R': { ...times } });
    expect(run(objects).faults).toEqual([null]);
    const font = objects.dict('5 0 R')!;
    const file = objects.dict(font['/FontDescriptor'])!['/FontFile3'];
    expect(objects.data(file)).toBe(serif);
    expect([font['/FirstChar'], font['/LastChar'], objects.list(font['/Widths'])[65]]).toEqual([0, 255, 722]);
  });
  it('finds a font that is not in the file and has no free copy', () => {
    expect(run(build('BT /F 12 Tf (A) Tj ET', { '/Font': { '/F': '5 0 R' } }, { '5 0 R': { ...times, '/BaseFont': '/Garamond' } })).faults).toEqual(['font']);
  });
  it('finds a wrong width and a missing sign', () => {
    const held = (widths: number[]): Record<string, Dict> => ({ '5 0 R': { ...times, '/BaseFont': '/Own', '/FirstChar': 65, '/LastChar': 66, '/Widths': widths, '/FontDescriptor': '6 0 R' }, '6 0 R': { '/Type': '/FontDescriptor', '/FontFile3': '7 0 R', '/Flags': 32 }, '7 0 R': { '/Subtype': '/Type1C' } });
    const check = (text: string, widths: number[]) => run(build(`BT /F 12 Tf (${text}) Tj ET`, { '/Font': { '/F': '5 0 R' } }, held(widths), {}, {}, { '7 0 R': serif })).faults;
    expect(check('AB', [722, 667])).toEqual([null]);
    expect(check('AB', [722, 500])).toEqual(['font']);
    expect(check('A', [722, 500])).toEqual([null]);
    expect(check('\\001', [722, 667])).toEqual(['font']);
  });
  it('lets hidden text be without a font, but not at level u', () => {
    const make = () => build('BT 3 Tr /F 12 Tf (A) Tj ET', { '/Font': { '/F': '5 0 R' } }, { '5 0 R': { ...times, '/BaseFont': '/Garamond' } });
    expect(run(make()).faults).toEqual([null]);
    expect(run(make(), '2u').faults).toEqual(['font']);
  });
  it('knows the many names of the standard fonts', () => {
    expect(['/Arial,Bold', '/ABCDEF+TimesNewRomanPS-BoldItalicMT', '/ArialMT', '/CourierNew', '/Symbol'].map(standardName)).toEqual(['Helvetica-Bold', 'Times-BoldItalic', 'Helvetica', 'Courier', 'Symbol']);
    expect(['/ArialNarrow', '/Arial-Black', '/Garamond'].map(standardName)).toEqual([null, null, null]);
  });
});

describe('the page check', () => {
  it('gives print colors a meaning', () => {
    const objects = build('0 0 0 1 k 0 0 9 9 re f', {});
    expect(run(objects).faults).toEqual([null]);
    const space = (objects.dict(objects.dict('3 0 R')!['/Resources'])!['/ColorSpace'] as Dict)['/DefaultCMYK'] as string[];
    expect([space[0], objects.data(space[1])]).toEqual(['/ICCBased', print]);
  });
  it('takes away what a page never uses', () => {
    const objects = build('/P Do', { '/XObject': { '/P': '5 0 R', '/Q': '6 0 R' } }, { '5 0 R': { '/Subtype': '/Image', '/ColorSpace': '/DeviceRGB', '/Interpolate': true }, '6 0 R': { '/Subtype': '/PS' } }, {}, {}, { '5 0 R': bytes('x') });
    expect(run(objects).faults).toEqual([null]);
    expect(objects.dict(objects.dict('3 0 R')!['/Resources'])!['/XObject']).toEqual({ '/P': '5 0 R' });
    expect(objects.dict('5 0 R')).not.toHaveProperty('/Interpolate');
  });
  it('refuses commands and names that nobody knows', () => {
    expect(run(build('/Nothing Do', {})).faults).toEqual(['content']);
    expect(run(build('1 2 magic', {})).faults).toEqual(['content']);
    expect(run(build('BT (A) Tj ET', {})).faults).toEqual(['content']);
  });
  it('ends when a part draws itself', () => {
    expect(run(build('/P Do', { '/XObject': { '/P': '5 0 R' } }, { '5 0 R': { '/Subtype': '/Form', '/Resources': { '/XObject': { '/P': '5 0 R' } } } }, {}, {}, { '5 0 R': bytes('/P Do') })).faults).toEqual([null]);
  });
  it('corrects drawing settings', () => {
    const objects = build('/G gs', { '/ExtGState': { '/G': '5 0 R' } }, { '5 0 R': { '/TR': '/Identity', '/BM': ['/Odd', '/Multiply'], '/ca': 0.5 } });
    expect(run(objects).faults).toEqual([null]);
    expect(objects.dict('5 0 R')).toEqual({ '/BM': '/Multiply', '/ca': 0.5 });
  });
});

describe('colors', () => {
  it('replaces a profile that no reader can use', () => {
    const objects = build('', {}, { '5 0 R': { '/N': 3, '/Alternate': '/DeviceRGB' }, '6 0 R': { '/N': 3 } }, {}, {}, { '5 0 R': bytes('bad'), '6 0 R': screen });
    const colors = new Colors(objects, print);
    expect(colors.space(['/ICCBased', '5 0 R'])).toBe('/DeviceRGB');
    expect(colors.space(['/ICCBased', '6 0 R'])).toEqual(['/ICCBased', '6 0 R']);
    expect(colors.space(['/Indexed', '/DeviceCMYK', 1, 'b:00'])).toEqual(['/Indexed', colors.printSpace, 1, 'b:00']);
    expect(colors.space('/Odd')).toBeNull();
  });
  it('gives a second look of an ink a second name', () => {
    const colors = new Colors(build('', {}), print);
    const ink = (end: number) => colors.space(['/Separation', '/Gold', '/DeviceRGB', { '/FunctionType': 2, '/C1': [end, 0, 0] }]) as string[];
    expect([ink(1)[1], ink(1)[1], ink(0.5)[1]]).toEqual(['/Gold', '/Gold', '/Gold 2']);
  });
  it('writes profiles that it accepts itself', () => {
    expect([isGoodProfile(screen, 3), isGoodProfile(print, 4), isGoodProfile(screen, 4), isGoodProfile(null, 3)]).toEqual([true, true, false, false]);
    for (const profile of [screen, print]) expect(new DataView(profile.buffer).getUint32(0)).toBe(profile.length);
  });
  it('knows common JPEG 2000 files', () => {
    const box = (type: string, data: number[]) => [0, 0, 0, data.length + 8, ...bytes(type), ...data];
    const head = (method: number, space: number) => Uint8Array.from([...box('jP  ', [13, 10, 135, 10]), ...box('ftyp', [...bytes('jp2 '), 0, 0, 0, 0]), ...box('jp2h', [...box('ihdr', [0, 0, 0, 1, 0, 0, 0, 1, 0, 3, 7, 7, 0, 0]), ...box('colr', [method, 0, 0, 0, 0, 0, space])])]);
    expect([isPlainJpx(head(1, 16)), isPlainJpx(head(1, 19)), isPlainJpx(head(4, 16)), isPlainJpx(bytes('xx'))]).toEqual([true, false, false, false]);
  });
});

describe('the clean-up', () => {
  it('keeps links and notes, and takes out all other actions', () => {
    const link = (action: Dict): Dict => ({ '/Subtype': '/Link', '/Rect': [0, 0, 9, 9], '/A': action, '/AP': {} });
    const objects = build('', {}, {
      '5 0 R': link({ '/S': '/URI', '/URI': 'u:https://example.org', '/Next': { '/S': '/JavaScript' } }), '6 0 R': link({ '/S': '/Launch' }), '7 0 R': { '/Subtype': '/Movie' }, '8 0 R': { '/Subtype': '/Text', '/Rect': [0, 0, 9, 9], '/Contents': 'u:Hello', '/Popup': '7 0 R' },
    }, {}, { '/Annots': ['5 0 R', '6 0 R', '7 0 R', '8 0 R'], '/AA': {}, '/Trans': {} });
    const page = objects.dict('3 0 R')!;
    cleanPage(objects, page);
    expect(page['/Annots']).toEqual(['5 0 R', '8 0 R']);
    expect(objects.dict('5 0 R')).toEqual({ '/Subtype': '/Link', '/Rect': [0, 0, 9, 9], '/A': { '/S': '/URI', '/URI': 'u:https://example.org' }, '/F': 4 });
    expect(objects.dict('8 0 R')).toMatchObject({ '/Contents': 'u:Hello', '/F': 28 });
    expect(objects.dict('8 0 R')).not.toHaveProperty('/Popup');
    expect(Object.keys(page)).not.toContain('/AA');
  });
  it('gives a page its own copy of what it takes from its parent', () => {
    const objects = build('', {}, { '2 0 R': { '/Type': '/Pages', '/Kids': ['3 0 R'], '/Rotate': 90, '/Parent': '5 0 R', '/MediaBox': [0, 0, 9, 9] }, '5 0 R': { '/CropBox': [1, 1, 8, 8] } });
    const page = objects.dict('3 0 R')!;
    cleanPage(objects, page);
    expect(page).toMatchObject({ '/Rotate': 90, '/CropBox': [1, 1, 8, 8], '/MediaBox': [0, 0, 595, 842] });
  });
  it('knows the sizes that the standard allows', () => {
    const check = (page: Dict) => { const objects = build('', {}, {}, {}, page); return [hasGoodSize(objects, objects.dict('3 0 R')!), '/TrimBox' in objects.dict('3 0 R')!]; };
    expect(check({ '/TrimBox': [0, 0, 100, 100] })).toEqual([true, true]);
    expect(check({ '/TrimBox': [0, 0, 1, 100] })).toEqual([true, false]);
    expect(check({ '/MediaBox': [0, 0, 20_000, 100] })).toEqual([false, false]);
  });
  it('lets a note stay apart from the page', () => {
    const objects = build('', {}, { '5 0 R': { '/Subtype': '/Text', '/Rect': [0, 0, 9, 9], '/AP': {} }, '6 0 R': { '/Subtype': '/Square', '/Rect': [0, 0, 9, 9], '/AP': {} } });
    keepNotes(objects);
    expect(Object.keys(objects.changes(String).objects)).toEqual(['5 0 R']);
  });
  it('takes scripts, forms and attached files out of the file', () => {
    const more = { '5 0 R': { '/Names': ['u:a', '6 0 R'] }, '6 0 R': { '/F': 'u:a.txt', '/EF': { '/F': '7 0 R' } }, '7 0 R': {} };
    const root = { '/OpenAction': { '/S': '/JavaScript' }, '/AcroForm': {}, '/Names': { '/JavaScript': {}, '/EmbeddedFiles': '5 0 R', '/Dests': '8 0 R' } };
    const make = () => build('', {}, more, root, {}, { '7 0 R': bytes('x') });
    const [without, withFiles] = [make(), make()];
    expect(cleanRoot(without, without.dict('1 0 R')!, false)).toBe(1);
    expect(without.dict('1 0 R')).toEqual({ '/Type': '/Catalog', '/Pages': '2 0 R', '/Names': { '/Dests': '8 0 R' } });
    expect(cleanRoot(withFiles, withFiles.dict('1 0 R')!, true)).toBe(0);
    expect(withFiles.dict('1 0 R')!['/AF']).toEqual(['6 0 R']);
    expect(withFiles.dict('6 0 R')).toEqual({ '/Type': '/Filespec', '/F': 'u:a.txt', '/UF': 'u:a.txt', '/EF': { '/F': '7 0 R', '/UF': '7 0 R' }, '/AFRelationship': '/Unspecified' });
    expect(withFiles.dict('7 0 R')).toEqual({ '/Type': '/EmbeddedFile', '/Subtype': '/application/octet-stream' });
  });
  it('names each view of the layers', () => {
    const objects = build('', {}, { '5 0 R': {}, '6 0 R': {} }, { '/OCProperties': { '/OCGs': ['5 0 R', '6 0 R'], '/D': { '/AS': [], '/Order': ['5 0 R'] } } });
    run(objects);
    expect((objects.dict('1 0 R')!['/OCProperties'] as Dict)['/D']).toEqual({ '/Name': 'u:View' });
  });
});

describe('the description', () => {
  it('reads dates', () => {
    expect(['D:20260304101500+08\'00\'', 'D:2026', 'D:20261399', 'yesterday', 'D:20260304101500Z'].map(isoDate)).toEqual(['2026-03-04T10:15:00+08:00', '2026-01-01T00:00:00Z', null, null, '2026-03-04T10:15:00Z']);
  });
  it('takes the facts from both places', () => {
    const about = aboutOf({ '/Title': 'u:Plan' }, '<dc:title><rdf:Alt><rdf:li>Old</rdf:li></rdf:Alt></dc:title><dc:creator><rdf:Seq><rdf:li>A &amp; B</rdf:li></rdf:Seq></dc:creator>');
    expect(about).toMatchObject({ title: 'Plan', author: 'A & B', created: null });
  });
  it('says the same in the description and in the old list', () => {
    const about = { title: 'A < B', author: '', subject: '', keywords: '', creator: 'Writer', created: '2026-03-04T10:15:00+08:00' };
    const xmp = archiveXmp(about, '3b', NOW);
    expect(xmp).toContain('<pdfaid:part>3</pdfaid:part>');
    expect(xmp).toContain('<pdfaid:conformance>B</pdfaid:conformance>');
    expect(xmp).toContain('A &#60; B');
    expect(xmp).toContain('<xmp:CreateDate>2026-03-04T10:15:00+08:00</xmp:CreateDate>');
    expect(archiveInfo(about, NOW)).toEqual({ '/Title': 'u:A < B', '/Creator': 'u:Writer', '/Producer': 'u:OwnPDF', '/CreationDate': "u:D:20260304101500+08'00", '/ModDate': 'u:D:20260304101500Z' });
  });
  it('puts one description and one meaning of colors into the file', () => {
    const objects = build('', {}, { '5 0 R': { '/Metadata': '6 0 R' }, '6 0 R': {} }, { '/Metadata': '6 0 R' }, {}, { '6 0 R': bytes('<dc:title>Old</dc:title>') });
    run(objects);
    const root = objects.dict('1 0 R')!;
    expect(new TextDecoder().decode(objects.data(root['/Metadata'])!)).toContain('Plan');
    expect(objects.dict('5 0 R')).toEqual({});
    expect(objects.data(objects.dict(objects.list(root['/OutputIntents'])[0])!['/DestOutputProfile'])).toBe(screen);
    expect(objects.dict('9 0 R')).not.toHaveProperty('/Odd');
  });
});
