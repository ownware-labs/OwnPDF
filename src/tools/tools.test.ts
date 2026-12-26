import { describe, expect, it } from 'vitest';
import { canAnswer, canMend, fitsTool, kindsOf, makePlan, nextTools, type ToolLogic } from '../core/tool.ts';
import type { Doc, PageItem, Plan } from '../core/types.ts';
import { anyToPdf } from './any-to-pdf/tool.ts';
import { deletePages } from './delete/tool.ts';
import { extract } from './extract/tool.ts';
import { extractImages } from './extract-images/tool.ts';
import { imagesToPdf } from './images-to-pdf/tool.ts';
import { merge } from './merge/tool.ts';
import { organize } from './organize/tool.ts';
import { pdfToImages } from './pdf-to-images/tool.ts';
import { repair } from './repair/tool.ts';
import { rotate } from './rotate/tool.ts';
import { signRequest } from './sign-request/tool.ts';
import { split } from './split/tool.ts';

const doc = (id: string, pages: number, extra: Partial<Doc> = {}): Doc => ({ id, name: `${id}.pdf`, size: 1, kind: 'pdf', format: 'pdf', guard: 'none', printable: true, pages: Array.from({ length: pages }, () => ({ width: 595, height: 842 })), ...extra });
const itemsFor = (...docs: Doc[]): PageItem[] => docs.flatMap((d) => d.pages.map((_, i) => ({ id: `${d.id}:${i + 1}`, fileId: d.id, page: i + 1, turn: 0, picked: false, cutAfter: false })));

function plan<O extends object>(tool: ToolLogic<O>, docs: Doc[], options: Partial<O> = {}, items = itemsFor(...docs), outName: string | null = null): Plan {
  const files = docs.map((d) => ({ id: d.id, name: d.name, size: 1, status: 'ready' as const, problem: null, facts: d }));
  const state = makePlan(tool, files, { docs, items, options: { ...tool.defaults, ...options }, outName, suffix: 'done', lang: 'en' });
  if (state.problem) throw state.problem;
  return state.plan;
}
const only = (result: Plan) => { if (result.kind !== 'assemble') throw new Error(result.kind); return result.outputs; };
const code = (value: string) => expect.objectContaining({ code: value });
const pages = (list: { pages: object[] }) => list.pages.map((page) => ('page' in page ? page.page : 'blank'));

describe('merge', () => {
  it('joins files with one bookmark each', () => {
    const [out] = only(plan(merge, [doc('a', 2), doc('b', 1)]));
    expect(out!.bookmarks).toEqual([{ title: 'a', page: 1 }, { title: 'b', page: 3 }]);
    expect(out!.name).toBe('a done.pdf');
  });
  it('adds a blank page so that each file starts on the right', () => {
    const [out] = only(plan(merge, [doc('a', 1), doc('b', 2), doc('c', 1)], { oddStart: true }));
    expect(pages(out!)).toEqual([1, 'blank', 1, 2, 1]);
    expect(out!.bookmarks.map((mark) => mark.page)).toEqual([1, 3, 5]);
  });
  it('needs two files', () => expect(() => plan(merge, [doc('a', 3)])).toThrow(code('one-more-file')));
  it('uses the name that the user typed', () => expect(only(plan(merge, [doc('a', 1), doc('b', 1)], {}, undefined, 'Our/file'))[0]!.name).toBe('Our file.pdf'));
});

describe('split', () => {
  it('cuts at the marks and names files in page order', () => {
    const items = itemsFor(doc('a', 12)).map((item) => ({ ...item, cutAfter: item.page === 5 }));
    expect(only(plan(split, [doc('a', 12)], {}, items)).map((out) => out.name)).toEqual(['a 01-05.pdf', 'a 06-12.pdf']);
  });
  it('splits every n pages', () => expect(only(plan(split, [doc('a', 5)], { mode: 'every', every: 2 })).map((out) => out.pages.length)).toEqual([2, 2, 1]));
  it('splits by ranges, apart or joined', () => {
    expect(only(plan(split, [doc('a', 5)], { mode: 'ranges', ranges: '1-2, 5' }))).toHaveLength(2);
    expect(pages(only(plan(split, [doc('a', 5)], { mode: 'ranges', ranges: '1-2, 5', joinRanges: true }))[0]!)).toEqual([1, 2, 5]);
  });
  it('marks the cuts and the pages that are left out', () => {
    const marks = split.marks!(itemsFor(doc('a', 5)), { ...split.defaults, mode: 'ranges', ranges: '1-2, 4' });
    expect([...marks.cuts]).toEqual(['a:2', 'a:4']);
    expect([...marks.left]).toEqual(['a:3', 'a:5']);
  });
  it('splits by size in bytes', () => expect(plan(split, [doc('a', 5)], { mode: 'size', sizeMb: 0.5 })).toMatchObject({ kind: 'split-by-size', maxBytes: 500_000 }));
  it.each([[{}, 'no-cuts'], [{ mode: 'every', every: 0 }, 'bad-number'], [{ mode: 'every', every: 9 }, 'no-cuts'], [{ mode: 'ranges', ranges: '' }, 'pick-pages'], [{ mode: 'size', sizeMb: 0 }, 'bad-number']] as const)('refuses %j', (options, problem) =>
    expect(() => plan(split, [doc('a', 5)], options)).toThrow(code(problem)));
});

describe('extract and delete', () => {
  const items = itemsFor(doc('a', 4)).map((item) => ({ ...item, picked: item.page % 2 === 0 }));
  it('extracts into one file or one file for each page', () => {
    expect(pages(only(plan(extract, [doc('a', 4)], {}, items))[0]!)).toEqual([2, 4]);
    expect(only(plan(extract, [doc('a', 4)], { joined: false }, items)).map((out) => out.name)).toEqual(['a 2.pdf', 'a 4.pdf']);
  });
  it('deletes the picked pages', () => expect(pages(only(plan(deletePages, [doc('a', 4)], {}, items))[0]!)).toEqual([1, 3]));
  it('keeps at least one page', () => {
    expect(() => plan(deletePages, [doc('a', 1)], {}, itemsFor(doc('a', 1)).map((item) => ({ ...item, picked: true })))).toThrow(code('cannot-remove-all'));
    expect(() => plan(deletePages, [doc('a', 1)])).toThrow(code('pick-pages'));
  });
});

describe('organize and rotate', () => {
  it('asks for a change first', () => {
    expect(() => plan(organize, [doc('a', 3)])).toThrow(code('nothing-changed'));
    expect(only(plan(organize, [doc('a', 3)], {}, [...itemsFor(doc('a', 3))].reverse()))[0]!.keepInfo).toBe(true);
  });
  it('writes only the files that were turned', () => {
    const docs = [doc('a', 2), doc('b', 1)];
    const items = itemsFor(...docs).map((item) => (item.fileId === 'b' ? { ...item, turn: 90 as const } : item));
    expect(only(plan(rotate, docs, {}, items)).map((out) => out.name)).toEqual(['b done.pdf']);
    expect(() => plan(rotate, docs)).toThrow(code('nothing-turned'));
  });
});

describe('images', () => {
  const photo = (id: string) => doc(id, 1, { kind: 'image', name: `${id}.jpg` });
  it('makes one PDF or one PDF for each image', () => {
    expect(plan(imagesToPdf, [photo('x'), photo('y')])).toMatchObject({ outputs: [{ name: 'x done.pdf', pages: [{}, {}] }] });
    expect(plan(imagesToPdf, [photo('x'), photo('y')], { joined: false })).toMatchObject({ outputs: [{ name: 'x.pdf' }, { name: 'y.pdf' }] });
  });
  it('uses the page field for one file only', () => {
    expect(plan(pdfToImages, [doc('a', 9)], { pages: '2-3, 3' })).toMatchObject({ files: [{ pages: [2, 3] }] });
    expect(plan(pdfToImages, [doc('a', 1), doc('b', 2)], { pages: '2' })).toMatchObject({ files: [{ pages: [1] }, { pages: [1, 2] }] });
  });
  it('gives files with the same name different names', () => {
    const twins = [doc('a', 1, { name: 'scan.pdf' }), doc('b', 1, { name: 'scan.pdf' })];
    expect(plan(extractImages, twins)).toMatchObject({ files: [{ baseName: 'scan' }, { baseName: 'scan (2)' }] });
  });
});

describe('next tools for a result', () => {
  const all = [merge, split, extract, deletePages, organize, rotate, imagesToPdf, pdfToImages, extractImages].map((logic) => ({ logic: { manifest: logic.manifest } }));
  const ids = (...args: [string, 'pdf' | 'image', number]) => nextTools(all, ...args, 9).map((tool) => tool.logic.manifest.id);

  it('never offers the same tool again', () => {
    expect(ids('split', 'pdf', 1)).not.toContain('split');
  });
  it('offers only tools that take many files for many files', () => {
    const many = ids('split', 'pdf', 3);
    expect(many).toContain('merge');
    expect(many).not.toContain('delete');
  });
  it('offers image tools for images only', () => {
    expect(ids('pdf-to-images', 'image', 1)).toEqual(['images-to-pdf']);
    expect(ids('pdf-to-images', 'image', 2)).toContain('merge');
  });
});

describe('tools for open files', () => {
  it('offers the Office engine only when a document is open', () => {
    expect(fitsTool(anyToPdf.manifest, new Set(['pdf', 'image']))).toBe(false);
    expect(fitsTool(anyToPdf.manifest, new Set(['pdf', 'text']))).toBe(true);
    expect(fitsTool(merge.manifest, new Set(['pdf', 'text']))).toBe(false);
  });
  it('come from what the files need', () => {
    expect(kindsOf([{ facts: null }, { facts: doc('a', 1, { kind: 'image' }) }])).toEqual(new Set(['pdf', 'image']));
    const asks = doc('a', 1, { request: {} as Doc['request'] });
    expect([canAnswer(signRequest.manifest, [asks]), canAnswer(signRequest.manifest, [asks, asks]), canAnswer(signRequest.manifest, [doc('b', 1)]), canAnswer(repair.manifest, [asks])]).toEqual([true, false, false, false]);
    expect([canMend(repair.manifest, 'needs-repair'), canMend(repair.manifest, 'locked'), canMend(split.manifest, 'needs-repair')]).toEqual([true, false, false]);
  });
});
