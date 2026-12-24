import { deflateSync } from 'node:zlib';
import { unzlibSync, zlibSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { Flate } from './objects.ts';
import { salvage } from './salvage.ts';
import { bytesOfText, latin, readDict, references, valueEnd } from './syntax.ts';
import { judge } from './verdict.ts';

const flate: Flate = {
  pack: (data) => zlibSync(data),
  unpack: (data) => {
    try { return { data: unzlibSync(data), whole: true }; } catch { return { data: new Uint8Array(0), whole: false }; }
  },
};

const object = (id: number, body: string): string => `${id} 0 obj\n${body}\nendobj\n`;
const stream = (id: number, body: string, length = body.length): string => object(id, `<< /Length ${length} >>\nstream\n${body}\nendstream`);
const page = (id: number, contents: number, more = ''): string => object(id, `<< /Type /Page /Parent 2 0 R /Contents ${contents} 0 R ${more}>>`);
const START = '%PDF-1.7\n' + object(1, '<< /Type /Catalog /Pages 2 0 R /Lang (en) >>') + object(2, '<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] /MediaBox [0 0 300 400] /Resources << >> >>');
const END = 'trailer\n<< /Size 7 /Root 1 0 R /Info 9 0 R >>\nstartxref\n5\n%%EOF\n';
const save = (text: string) => {
  const saved = salvage(bytesOfText(text), flate);
  return saved && { ...saved, text: latin(saved.bytes) };
};

describe('the text form of objects', () => {
  it('reads a dictionary with every kind of value', () => {
    const dict = readDict(bytesOfText('<< /A 5 0 R /B [1 2 0 R <0a>] /C (a \\) (b) >>) /D<</E/F>>/G 7 /H true % note\n /I -1.5 >>'));
    expect(Object.fromEntries(dict!)).toEqual({ '/A': '5 0 R', '/B': '[1 2 0 R <0a>]', '/C': '(a \\) (b) >>)', '/D': '<</E/F>>', '/G': '7', '/H': 'true', '/I': '-1.5' });
    expect(references(dict!.get('/B'))).toEqual([2]);
  });
  it('sees that a value ends too early', () => {
    for (const cut of ['<< /A 5', '[1 2', '(abc', '<0a']) expect(valueEnd(bytesOfText(cut), 0)).toBe(-1);
  });
});

describe('salvage', () => {
  it('finds all pages without an index, and keeps the catalog', () => {
    const saved = save(START + page(3, 5) + page(4, 6) + stream(5, 'one\n') + stream(6, 'two\n') + END)!;
    expect(saved).toMatchObject({ pages: 2, lost: 0, weak: [] });
    expect(saved.text).toContain('/Lang (en)');
    expect(saved.text).toContain('/MediaBox [0 0 300 400]');
    expect(saved.text).toContain('/Info 9 0 R');
  });
  it('writes an index with the right places', () => {
    const { text } = save(START + page(3, 5) + page(4, 6) + stream(5, 'one\n') + stream(6, 'two\n') + END)!;
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const rows = text.slice(start).split('\n').slice(2).filter((row) => / n $/.test(row));
    expect(rows).toHaveLength(8);
    for (const row of rows) expect(text.slice(Number(row.slice(0, 10)))).toMatch(/^\d+ 0 obj/);
  });
  it('counts lost pages and marks pages with missing parts', () => {
    const cut = START + page(3, 5) + stream(5, 'first line\nsecond li').replace('\nendstream\nendobj\n', '');
    const saved = save(cut)!;
    expect(saved).toMatchObject({ pages: 1, lost: 1, weak: [1] });
    expect(saved.text).toContain('first line\n');
    expect(saved.text).not.toContain('second li');
  });
  it('leaves out a page that lost all its contents', () => {
    expect(save(START + page(3, 5) + page(4, 6) + stream(5, 'one\n'))).toMatchObject({ pages: 1, lost: 1, weak: [] });
  });
  it('uses the order of the file when the page list is lost', () => {
    const saved = save('%PDF-1.7\n' + page(8, 5) + page(3, 6) + stream(5, 'one\n') + stream(6, 'two\n'))!;
    expect(saved).toMatchObject({ pages: 2, lost: 0, weak: [] });
    expect(saved.text).toContain('/Kids [8 0 R 3 0 R]');
    expect(saved.text).toContain('/MediaBox [0 0 595 842]');
  });
  it('trusts the end mark more than a wrong length', () => {
    expect(save(START + page(3, 5) + page(4, 6) + stream(5, 'one\n', 2) + stream(6, 'two\n', 900) + END)).toMatchObject({ pages: 2, weak: [] });
  });
  it('takes the last version of an object', () => {
    const { text } = save(START + page(3, 5) + page(4, 6) + stream(5, 'old\n') + stream(6, 'two\n') + END + stream(5, 'new\n') + END)!;
    expect(text).toContain('new');
    expect(text).not.toContain('old');
  });
  it('reads objects in a compressed group', () => {
    const [a, b] = ['<< /Type /Page /Parent 2 0 R /Contents 5 0 R >>', '<< /Type /Page /Parent 2 0 R /Contents 6 0 R >>'];
    const heads = `3 0 4 ${a.length + 1} `;
    const packed = deflateSync(Buffer.from(`${heads}${a} ${b}`)).toString('latin1');
    const group = object(20, `<< /Type /ObjStm /N 2 /First ${heads.length} /Filter /FlateDecode /Length ${packed.length} >>\nstream\n${packed}\nendstream`);
    expect(save(START + stream(5, 'one\n') + stream(6, 'two\n') + group + END)).toMatchObject({ pages: 2, lost: 0, weak: [] });
  });
  it('gives up on encrypted files and on files without pages', () => {
    expect(save(START + page(3, 5) + stream(5, 'one\n') + 'trailer\n<< /Root 1 0 R /Encrypt 9 0 R >>\n')).toBeNull();
    expect(save('This is no PDF.')).toBeNull();
    expect(save('')).toBeNull();
  });
  it('does not hang on a page list that points to itself', () => {
    expect(save('%PDF-1.7\n' + object(1, '<< /Type /Catalog /Pages 2 0 R >>') + object(2, '<< /Type /Pages /Parent 2 0 R /Kids [2 0 R 3 0 R] >>') + page(3, 5) + stream(5, 'one\n') + END)).toMatchObject({ pages: 1 });
  });
});

describe('judge', () => {
  const saved = (pages: number, lost = 0, weak: number[] = []) => ({ pages, lost, weak });
  it('says when there was no fault', () => expect(judge(true, 5, null)).toEqual({ use: 'whole', findings: [{ code: 'no-fault' }] }));
  it('finds a broken part in a file with a good structure', () => expect(judge(true, 5, saved(5, 0, [2]))).toEqual({ use: 'whole', findings: [{ code: 'pages-weak', pages: [2] }] }));
  it('does not believe that a sound file lost pages', () => expect(judge(true, 6, saved(5, 1))).toEqual({ use: 'whole', findings: [{ code: 'no-fault' }] }));
  it('prefers the file itself when all pages are there', () => expect(judge(false, 5, saved(5))).toEqual({ use: 'whole', findings: [{ code: 'repaired' }] }));
  it('uses the parts when the engine cannot open the file', () => expect(judge(false, null, saved(3, 2, [3]))).toEqual({ use: 'parts', findings: [{ code: 'pages-lost', count: 2 }, { code: 'pages-weak', pages: [3] }] }));
  it('uses the parts when the engine misses pages, or counts pages that are gone', () => {
    expect(judge(false, 2, saved(5))!.use).toBe('parts');
    expect(judge(false, 5, saved(3, 2))!.use).toBe('parts');
  });
  it('trusts the engine when it sees more pages and none is known to be lost', () => expect(judge(false, 6, saved(5))).toEqual({ use: 'whole', findings: [{ code: 'repaired' }] }));
  it('gives up when nothing is left', () => expect(judge(false, null, null)).toBeNull());
});
