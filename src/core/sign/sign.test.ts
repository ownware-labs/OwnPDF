import { describe, expect, it } from 'vitest';
import { EC_PERSON, OFFICE, ROOT, RSA_PERSON } from '../../../tests/fixtures/openCertificates.ts';
import { PdfObjects, type Dict } from '../archive/objects.ts';
import { Problem } from '../errors.ts';
import type { QpdfJson } from '../qpdfArgs.ts';
import type { Doc } from '../types.ts';
import { chainOf, isCurrent, lifeFrom, readCertificate, type Certificate } from './certificate.ts';
import { roomFor, signatureOf, signedFacts } from './cms.ts';
import { der, id, idText, partAt, partsOf, setOf, whole } from './der.ts';
import { drawnBox, newSealOptions, pageToSign, planSeal, resizedBox, shownBox, usualBox, withFacts, type SealOptions } from './options.ts';
import { addSignature, signFacts } from './places.ts';
import { readableTime, sealMarks, type SealLook } from './seal.ts';
import { closeUpdate, endingOf, openSignature, updateOf, valueText } from './update.ts';

const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const text = (data: Uint8Array) => Array.from(data, (byte) => String.fromCharCode(byte)).join('');
const hex = (data: Uint8Array) => Array.from(data, (byte) => byte.toString(16).padStart(2, '0')).join('');
const open = (base64: string) => bytes(atob(base64));
const codeOf = (work: () => unknown): string => {
  try {
    work();
  } catch (error) {
    if (error instanceof Problem) return error.code;
    throw error;
  }
  return 'fine';
};

describe('the binary form', () => {
  it('writes lengths, numbers and names as the standard shows them', () => {
    expect(hex(der(4, new Uint8Array(3)))).toBe('0403000000');
    expect(hex(der(4, new Uint8Array(200))).slice(0, 6)).toBe('0481c8');
    expect(hex(der(4, new Uint8Array(300))).slice(0, 8)).toBe('0482012c');
    expect(hex(whole(new Uint8Array([0, 0, 0x80])))).toBe('02020080');
    expect(hex(whole(new Uint8Array(4)))).toBe('020100');
    expect(hex(id('1.2.840.113549.1.7.2'))).toBe('06092a864886f70d010702');
  });
  it('sorts the parts of a set', () => expect(hex(setOf(der(4, bytes('b')), der(4, bytes('ab')), der(4, bytes('a'))))).toBe('310a040161040162' + '04026162'));
  it('reads what it wrote', () => {
    const part = partAt(der(0x30, id('2.16.840.1.101.3.4.2.1'), der(4, new Uint8Array(500))));
    expect(partsOf(part.body).map(({ tag, body }) => [tag, body.length])).toEqual([[6, 9], [4, 500]]);
    expect(idText(partsOf(part.body)[0]!.body)).toBe('2.16.840.1.101.3.4.2.1');
  });
  it('refuses a part that is longer than its data', () => {
    for (const data of ['', '30', '3005', '300504', '3080', '3085ffffffffff']) expect(codeOf(() => partAt(Uint8Array.from(data.match(/../g) ?? [], (pair) => parseInt(pair, 16)))), data).toBe('certificate-broken');
  });
});

describe('a certificate', () => {
  it('says who has it, who gave it, and how long it is good', () => {
    expect(readCertificate(open(RSA_PERSON))).toMatchObject({ name: 'Aminah Yusof', issuer: 'Test Office', ownMade: false, signs: true, key: { kind: 'rsa' }, from: expect.stringMatching(/^2026-12-\d\dT[\d:]{8}Z$/), to: expect.stringMatching(/^2051-/) });
    expect(readCertificate(open(EC_PERSON))).toMatchObject({ name: '陈小明', key: { kind: 'ec', curve: 'P-256' } });
  });
  it('is good between its two times, and a new one for five years', () => {
    const now = Date.UTC(2026, 2, 4, 10);
    const life = lifeFrom(now);
    const { from, to } = { from: new Date(life.from).toISOString(), to: new Date(life.to).toISOString() };
    expect([from, to.slice(0, 7)]).toEqual(['2026-03-04T09:00:00.000Z', '2031-03']);
    expect([isCurrent({ from, to }, new Date(now).toISOString()), isCurrent({ from, to }, '2026-03-04T08:59:59.000Z'), isCurrent({ from, to }, '2031-04-01T00:00:00.000Z')]).toEqual([true, false, false]);
  });
  it('that is made for other work does not sign', () => expect(readCertificate(open(OFFICE)).signs).toBe(false));
  it('comes with those that vouch for it, in order', () => {
    const [own, office, root] = [open(RSA_PERSON), open(OFFICE), open(ROOT)];
    expect(chainOf(own, [root, own, open(EC_PERSON), office])).toEqual([own, office, root]);
    expect(chainOf(root, [office])).toEqual([root]);
  });
  it('that is cut or something else is refused', () => {
    const own = open(RSA_PERSON);
    for (const data of [own.slice(0, 300), bytes('hello'), der(0x30), der(0x30, der(0x30)), new Uint8Array()]) expect(codeOf(() => readCertificate(data))).toBe('certificate-broken');
  });
});

describe('the signature', () => {
  const facts = signedFacts(new Uint8Array(32).fill(1), new Uint8Array(32).fill(2));
  it('holds the digest of the file and of the certificate', () => {
    expect(facts[0]).toBe(0x31);
    expect(partsOf(partAt(facts).body).map((part) => idText(partsOf(part.body)[0]!.body)).sort()).toEqual(['1.2.840.113549.1.9.16.2.47', '1.2.840.113549.1.9.3', '1.2.840.113549.1.9.4']);
    expect(hex(facts)).toContain(`0420${'01'.repeat(32)}`);
  });
  it('always fits its place, whatever the numbers of the key are', () => {
    const rsa = [open(RSA_PERSON), open(OFFICE)];
    expect(roomFor(rsa, { kind: 'rsa' })).toBeGreaterThanOrEqual(signatureOf(rsa, { kind: 'rsa' }, facts, new Uint8Array(256).fill(0xff)).length);
    const ec = { kind: 'ec', curve: 'P-256' } as const;
    const room = roomFor([open(EC_PERSON)], ec);
    for (const byte of [0, 1, 0x7f, 0x80, 0xff]) expect(signatureOf([open(EC_PERSON)], ec, facts, new Uint8Array(64).fill(byte)).length).toBeLessThanOrEqual(room);
  });
});

describe('an update at the end of a file', () => {
  it('writes each kind of value', () => {
    expect(valueText({ '/A b#(': ['u:a(b)\\', 'u:é', 'b:0aff', '12 0 R', 1.5, -0, 0.0000001, true, null], '/N': 'n:/x#80', '/B': '/Name', '/Gone': undefined }))
      .toBe('<</A#20b#23#28 [(a\\(b\\)\\\\) <feff00e9> <0aff> 12 0 R 1.5 0 0 true null] /N /x#80 /B /Name>>');
  });
  it('finds the newest index, and leaves a file alone that has none', () => {
    const old = '%PDF-1.7\nxref\n0 1\n';
    expect(endingOf(bytes(`${old}startxref\n0\n%%EOF\nmore startxref\n9\n%%EOF\n`))).toEqual({ at: 9, packed: false });
    expect(endingOf(bytes('%PDF-1.7\n5 0 obj\n<</Type/XRef>>startxref\n9\n%%EOF'))).toEqual({ at: 9, packed: true });
    for (const wrong of [`${old}startxref\n7\n%%EOF`, `${old}startxref\n900\n%%EOF`, `${old}`, ` ${old}startxref\n10\n%%EOF`]) expect(endingOf(bytes(wrong)), wrong).toBeNull();
  });
  it.each([false, true])('keeps the place of the signature out of what is signed (packed: %s)', (packed) => {
    const signature = { ...{ '/Reason': 'u:/Contents <[0 0000000000 0000000000 0000000000]' }, ...openSignature(4) };
    const update = updateOf(1000, { at: 9, packed }, [{ ref: '3 0 R', dict: { '/A': 1 }, data: bytes('data') }, { ref: '12 0 R', dict: signature, data: null }], { size: 13, root: '1 0 R', info: null, id: ['b:aa', 'b:bb'] }, '12 0 R');
    const tail = text(closeUpdate(update, new Uint8Array([0xab, 0xcd])));
    expect(tail.slice(update.from, update.to)).toBe('<abcd0000>');
    expect(tail).toContain(`[0 ${1000 + update.from} ${1000 + update.to} ${tail.length - update.to}]`);
    expect(tail).toContain('(/Contents <[0 0000000000 0000000000 0000000000])');
    const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(tail)![1]) - 1000;
    expect(tail.slice(start, start + 8)).toBe(packed ? '13 0 obj' : 'xref\n3 1');
    expect(tail).toContain(packed ? '/Index [3 1 12 2]' : `12 1\n${String(1000 + tail.indexOf('12 0 obj')).padStart(10, '0')} 00000 n \n`);
    expect(tail).toContain(packed ? '/Size 14' : '/Size 13');
  });
});

type More = Record<string, Dict>;
/** Page 1 is object 3. Object 7 is the form. */
const build = (more: More, { page = {}, root = {} }: { page?: Dict; root?: Dict } = {}): PdfObjects => {
  const all: More = { '1 0 R': { '/Type': '/Catalog', '/Pages': '2 0 R', ...root }, '2 0 R': { '/Type': '/Pages', '/Kids': ['3 0 R'], '/Count': 1, '/MediaBox': [0, 0, 200, 100] }, '3 0 R': { '/Type': '/Page', '/Parent': '2 0 R', ...page }, ...more };
  return new PdfObjects({ qpdf: [{ maxobjectid: 20 }, { ...Object.fromEntries(Object.entries(all).map(([ref, value]) => [`obj:${ref}`, { value }])), trailer: { value: { '/Root': '1 0 R' } } }] } as unknown as QpdfJson, new Map());
};
const field = (name: string, more: Dict = {}): Dict => ({ '/Subtype': '/Widget', '/FT': '/Sig', '/T': `u:${name}`, '/Rect': [10, 20, 60, 40], ...more });
const rule = (method: string, more: Dict): Dict => ({ '/Type': '/Sig', '/Reference': [{ '/TransformMethod': method, '/TransformParams': more }] });
const withForm = (more: More, fields: string[]) => build(more, { root: { '/AcroForm': { '/Fields': fields } }, page: { '/Annots': [...fields] } });
const PAGES = ['3 0 R'];

describe('the fields of a file', () => {
  it('that wait for a signature have their place as it is seen', () => {
    const objects = withForm({ '5 0 R': field('A'), '6 0 R': field('B', { '/Rect': [0, 0, 0, 0] }), '7 0 R': field('C', { '/FT': '/Tx' }) }, ['5 0 R', '6 0 R', '7 0 R']);
    expect(signFacts(objects, PAGES)).toEqual({ fields: [{ name: 'A', page: 1, area: { x: 10, y: 60, right: 60, bottom: 80 } }, { name: 'B', page: 1, area: null }], signed: 0, onlyFields: false, stop: null });
    // A look at a file changes nothing in it.
    expect(objects.changes(String).objects).toEqual({});
  });
  it('are found below a group, and through a widget of their own', () => {
    const objects = build({ '5 0 R': { '/T': 'u:deal', '/FT': '/Sig', '/Kids': ['6 0 R'] }, '6 0 R': { '/T': 'u:buyer', '/Kids': ['7 0 R'] }, '7 0 R': { '/Subtype': '/Widget', '/Rect': [0, 0, 20, 10] } }, { root: { '/AcroForm': { '/Fields': ['5 0 R'] } }, page: { '/Annots': ['7 0 R'] } });
    expect(signFacts(objects, PAGES).fields).toEqual([{ name: 'deal.buyer', page: 1, area: { x: 0, y: 90, right: 20, bottom: 100 } }]);
  });
  it('follow the rule of a signature that is there', () => {
    const facts = (signature: Dict, more: Dict = {}) => {
      const { signed, onlyFields, stop } = signFacts(withForm({ '5 0 R': field('A', { '/V': '8 0 R', ...more }), '6 0 R': field('B'), '8 0 R': signature }, ['5 0 R', '6 0 R']), PAGES);
      return [signed, onlyFields, stop];
    };
    expect(facts({ '/Type': '/Sig' })).toEqual([1, false, null]);
    expect(facts(rule('/DocMDP', { '/P': 1 }))).toEqual([1, false, 'signed-final']);
    expect(facts(rule('/DocMDP', { '/P': 2 }))).toEqual([1, true, null]);
    expect(facts(rule('/DocMDP', {}))).toEqual([1, true, null]);
    expect(facts(rule('/DocMDP', { '/P': 3 }))).toEqual([1, false, null]);
    expect(facts(rule('/FieldMDP', { '/P': 1 }))).toEqual([1, false, null]);
    expect(facts({ '/Type': '/Sig' }, { '/Lock': { '/P': 1 } })).toEqual([1, false, 'signed-final']);
    expect(signFacts(withForm({ '5 0 R': field('A', { '/V': '8 0 R' }), '8 0 R': rule('/DocMDP', { '/P': 2 }) }, ['5 0 R']), PAGES).stop).toBe('signed-final');
  });
});

describe('a new signature', () => {
  it('gets a form, a field with a free name, and a place on the page', () => {
    const objects = withForm({ '5 0 R': field('Signature1', { '/V': '8 0 R' }), '8 0 R': { '/Type': '/Sig' } }, ['5 0 R']);
    const look = objects.add({ '/Type': '/XObject' }, new Uint8Array());
    const value = addSignature(objects, PAGES, { field: null, page: 1, area: { x: 10, y: 60, right: 60, bottom: 80 } }, { '/Type': '/Sig' }, look);
    const { objects: changes } = objects.changes(String);
    const added = `${Number(value.split(' ')[0]) + 1} 0 R`;
    expect(changes[added]).toEqual({ value: { '/Type': '/Annot', '/Subtype': '/Widget', '/FT': '/Sig', '/T': 'u:Signature2', '/V': value, '/F': 132, '/P': '3 0 R', '/Rect': [10, 20, 60, 40], '/AP': { '/N': look } } });
    expect(objects.dict('3 0 R')!['/Annots']).toEqual(['5 0 R', added]);
    expect(objects.dict('1 0 R')!['/AcroForm']).toEqual({ '/Fields': ['5 0 R', added], '/SigFlags': 3 });
  });
  it.each([[0, [1, 0, 0, 1], [10, 20, 60, 40]], [90, [0, 1, -1, 0], [160, 10, 180, 60]], [180, [-1, 0, 0, -1], [140, 60, 190, 80]], [270, [0, -1, 1, 0], [20, 40, 40, 90]]])('stands upright on a page that is turned by %i', (turn, matrix, rect) => {
    const objects = build({}, { page: { '/Rotate': turn } });
    const look = objects.add({}, new Uint8Array());
    const height = turn % 180 ? 200 : 100;
    addSignature(objects, PAGES, { field: null, page: 1, area: { x: 10, y: height - 40, right: 60, bottom: height - 20 } }, {}, look);
    expect((objects.dict(look)!['/Matrix'] as number[]).map((value) => value + 0)).toEqual([...matrix, 0, 0]);
    expect(objects.dict(objects.list(objects.dict('3 0 R')!['/Annots'])[0])!['/Rect']).toEqual(rect);
    // The page itself still takes its size from the list above it.
    expect(objects.dict('3 0 R')!['/MediaBox']).toBeUndefined();
  });
  it('goes into a field that waits for it', () => {
    const objects = withForm({ '5 0 R': field('A') }, ['5 0 R']);
    const value = addSignature(objects, PAGES, { field: 'A', page: 1, area: null }, {}, null);
    expect(objects.dict('5 0 R')).toMatchObject({ '/V': value, '/Rect': [10, 20, 60, 40] });
    expect(objects.dict('3 0 R')!['/Annots']).toEqual(['5 0 R']);
  });
});

const PAGE = { width: 600, height: 800 };
const words = { by: 'Signed by', date: 'Date:', reason: 'Reason:', place: 'Place:' };
const person: Certificate = { id: 'k1', name: 'Aminah Yusof', issuer: 'Test Office', from: '', to: '', ownMade: false, current: true };

describe('the look of a signature', () => {
  const look: SealLook = { signature: null, name: 'Aminah Yusof', date: true, reason: 'I agree', place: '', words };
  const lines = (size: typeof PAGE, more: Partial<SealLook> = {}) => sealMarks({ ...look, ...more }, size, '2026-03-04 10:15').flatMap((mark) => (mark.kind === 'text' ? [mark] : []));
  it('names the person, the date and the reason', () => {
    const [mark] = lines({ width: 220, height: 70 });
    expect(mark!.text).toBe('Signed by Aminah Yusof\nDate: 2026-03-04 10:15\nReason: I agree');
  });
  it.each([[220, 70], [60, 200], [40, 16], [500, 30], [30, 30]])('stays inside a box of %i by %i', (width, height) => {
    for (const reason of ['', 'A long reason with many words that must go to the next line', '我同意本合同的全部条款并已收到副本', 'Unbreakablewordthatislongerthanthebox']) {
      for (const signature of [null, { kind: 'text', text: 'Aminah', font: 'hand', color: '#000000' }, { kind: 'ink', strokes: [[[0, 0], [1, 1]]], width: 100, height: 40, color: '#000000' }] as const) {
        for (const mark of sealMarks({ ...look, reason, signature: signature as SealLook['signature'] }, { width, height }, '2026-03-04 10:15')) {
          expect(mark.x + mark.width, `${mark.kind} "${reason}"`).toBeLessThanOrEqual(width + 0.01);
          expect(mark.x).toBeGreaterThanOrEqual(0);
          if (mark.kind !== 'text' || mark.size > 3) expect(mark.y + mark.height, `${mark.kind} "${reason}"`).toBeLessThanOrEqual(height + 0.01);
        }
      }
    }
  });
  it('writes the time in the same way in every country', () => expect(readableTime('2026-03-04T10:15:30+08:00')).toBe('2026-03-04 10:15 +08:00'));
});

describe('the choices', () => {
  const docs = [{ id: 'f1', name: 'deed.pdf', kind: 'pdf', format: 'pdf', guard: 'none', pages: [PAGE] }] as unknown as Doc[];
  const none = { fields: [], signed: 0, onlyFields: false, stop: null };
  const plan = (options: Partial<SealOptions>) => planSeal({ docs, items: [], options: { ...newSealOptions(), ...options }, outName: null, suffix: 'signed', lang: 'en' }, words);
  const box = { x: 10, y: 20, width: 100, height: 50 };
  it('say what is still missing', () => {
    expect(codeOf(() => plan({}))).toBe('certificate-missing');
    expect(codeOf(() => plan({ certificate: person }))).toBe('reading-fields');
    expect(codeOf(() => plan({ certificate: { ...person, current: false }, facts: none }))).toBe('certificate-expired');
    expect(codeOf(() => plan({ certificate: person, facts: none }))).toBe('signature-place');
    expect(codeOf(() => plan({ certificate: person, facts: { ...none, stop: 'signed-final' } }))).toBe('signed-final');
    expect(codeOf(() => plan({ certificate: person, facts: { ...none, onlyFields: true }, place: { page: 1, box } }))).toBe('signature-place');
  });
  it('become a plan', () => {
    expect(plan({ certificate: person, facts: none, place: { page: 1, box }, reason: ' I agree ' })).toMatchObject({ kind: 'certify', certificate: 'k1', reason: 'I agree', outputs: [{ fileId: 'f1', name: 'deed signed.pdf', place: { field: null, page: 1, area: { x: 10, y: 20, right: 110, bottom: 70 } } }] });
    expect(plan({ certificate: person, facts: none, shown: false, place: { page: 1, box } })).toMatchObject({ look: null, outputs: [{ place: { area: null } }] });
  });
  it('start with the first field of the file', () => {
    const facts = { ...none, fields: [{ name: 'A', page: 2, area: { x: 1, y: 2, right: 11, bottom: 7 } }] };
    const options = { ...newSealOptions(), ...withFacts(facts, newSealOptions()) };
    expect([options.page, options.field, shownBox(options)]).toEqual([2, 'A', { page: 2, box: { x: 1, y: 2, width: 10, height: 5 } }]);
  });
  it('start on the last page, but never move a choice that is there', () => {
    const facts = { fields: [], signed: 0, onlyFields: false, stop: null };
    const waiting = { ...facts, fields: [{ name: 'A', page: 2, area: null }] };
    const start = newSealOptions();
    expect([pageToSign(start, 5), pageToSign({ ...start, ...withFacts(facts, start) }, 5), pageToSign({ ...start, page: 2 }, 5)]).toEqual([5, 5, 2]);
    // The editor opens again when somebody comes back from the result.
    expect(withFacts(waiting, { ...start, facts: waiting, field: 'B', page: 3 })).toEqual({ facts: waiting });
    expect(withFacts(waiting, { ...start, place: { page: 1, box: { x: 1, y: 2, width: 90, height: 50 } } })).toEqual({ facts: waiting });
  });
  it('keep each box on the page', () => {
    for (const page of [PAGE, { width: 100, height: 60 }, { width: 50, height: 2000 }]) {
      for (const made of [usualBox(page), drawnBox([0, 0], [0, 0], page), drawnBox([page.width, page.height], [page.width - 1, page.height - 90], page), resizedBox(usualBox(page), 5000, 5000, page), resizedBox(usualBox(page), -5000, -5000, page)]) {
        expect([made.x >= 0, made.y >= 0, made.x + made.width <= page.width + 0.01, made.y + made.height <= page.height + 0.01, made.width > 0, made.height > 0]).toEqual([true, true, true, true, true, true]);
      }
    }
  });
});
