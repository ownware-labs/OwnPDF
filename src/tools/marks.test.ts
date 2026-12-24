import { describe, expect, it } from 'vitest';
import type { TextMark } from '../core/marks.ts';
import { makePlan, type ToolLogic } from '../core/tool.ts';
import type { Doc, Plan } from '../core/types.ts';
import { compress } from './compress/tool.ts';
import { crop } from './crop/tool.ts';
import { fillForms } from './fill-forms/tool.ts';
import { pageNumbers } from './page-numbers/tool.ts';
import { makeLock, protect, type ProtectOptions } from './protect/tool.ts';
import { unlock } from './unlock/tool.ts';
import { watermark } from './watermark/tool.ts';

const doc = (id: string, pages: number, extra: Partial<Doc> = {}): Doc => ({ id, name: `${id}.pdf`, size: 1, kind: 'pdf', format: 'pdf', guard: 'none', printable: true, pages: Array.from({ length: pages }, () => ({ width: 600, height: 800 })), ...extra });
function plan<O extends object>(tool: ToolLogic<O>, docs: Doc[], options: Partial<O> = {}): Plan {
  const files = docs.map((d) => ({ id: d.id, name: d.name, size: 1, status: 'ready' as const, problem: null, facts: d }));
  const state = makePlan(tool, files, { docs, items: [], options: { ...tool.defaults, ...options }, outName: null, suffix: 'done', lang: 'en' });
  if (state.problem) throw state.problem;
  return state.plan;
}
const code = (value: string) => expect.objectContaining({ code: value });
const marks = (result: Plan) => { if (result.kind !== 'stamp') throw new Error(result.kind); return result.outputs[0]!.marks as TextMark[]; };

describe('page numbers', () => {
  it('count from the first number, only on the chosen pages', () => {
    const list = marks(plan(pageNumbers, [doc('a', 5)], { format: '{n}/{p}', first: 7, range: '4, 2-3' }));
    expect(list.map((mark) => [mark.page, mark.text])).toEqual([[2, '7/9'], [3, '8/9'], [4, '9/9']]);
  });
  it('change sides on facing pages', () => {
    const [first, second] = marks(plan(pageNumbers, [doc('a', 2)], { spot: 'br', facing: true }));
    expect(first!.x).toBeGreaterThan(500);
    expect(second!.x).toBe(30);
  });
  it.each([[{ format: ' ' }, 'write-text'], [{ first: 0 }, 'bad-number'], [{ size: 0 }, 'bad-number'], [{ range: '9' }, 'range-outside']] as const)('refuse %j', (options, problem) =>
    expect(() => plan(pageNumbers, [doc('a', 2)], options)).toThrow(code(problem)));
  it('show on the mat before the work starts', () => expect([...pageNumbers.preview!([doc('a', 2)], pageNumbers.defaults).keys()]).toEqual(['a:1', 'a:2']));
});

describe('a watermark', () => {
  it('needs its text or its picture', () => {
    expect(() => plan(watermark, [doc('a', 1)])).toThrow(code('write-text'));
    expect(() => plan(watermark, [doc('a', 1)], { kind: 'picture' })).toThrow(code('pick-picture'));
  });
  it('repeats nine times on each page', () => expect(marks(plan(watermark, [doc('a', 2)], { text: 'Draft', everywhere: true }))).toHaveLength(18));
  it('gives a picture its share of the page width', () => {
    const picture = { asset: 'p', src: 'blob:', width: 200, height: 100 };
    expect(marks(plan(watermark, [doc('a', 1)], { kind: 'picture', picture, share: 50 }))[0]).toMatchObject({ width: 300, height: 150, x: 150, y: 325 });
  });
});

describe('protection', () => {
  const lock = (options: Partial<ProtectOptions>) => makeLock({ ...protect.defaults, ...options });
  it('uses the open password for everything, or a second one for the limits', () => {
    expect(lock({ password: 'a', repeat: 'a' })).toEqual({ open: 'a', owner: 'a', print: true, copy: true, change: true });
    expect(lock({ ask: false, limit: true, owner: 'b' })).toEqual({ open: '', owner: 'b', print: true, copy: false, change: false });
  });
  it.each([
    [{}, 'password-missing'], [{ ask: false }, 'password-missing'], [{ password: 'a', repeat: 'b' }, 'password-mismatch'], [{ password: 'a', repeat: 'a', limit: true }, 'owner-missing'],
    [{ password: 'a', repeat: 'a', limit: true, owner: 'a' }, 'owner-same'], [{ ask: false, limit: true, owner: 'b', copy: true, change: true }, 'limits-missing'],
    [{ password: '密'.repeat(43), repeat: '密'.repeat(43) }, 'password-long'],
  ] as [Partial<ProtectOptions>, string][])('refuses %j', (options, problem) => expect(() => lock(options)).toThrow(code(problem)));
  it('is removed only from files that have it', () => {
    expect(() => plan(unlock, [doc('a', 1)])).toThrow(code('not-protected'));
    expect(plan(unlock, [doc('a', 1), doc('b', 1, { guard: 'password' })])).toMatchObject({ lock: null, outputs: [{ fileId: 'b', name: 'b done.pdf' }] });
  });
});

describe('other plans', () => {
  it('compress to a size in bytes', () => {
    expect(plan(compress, [doc('a', 1)], { mode: 'target', targetMb: 1.5 })).toMatchObject({ goal: { maxBytes: 1_500_000 } });
    expect(() => plan(compress, [doc('a', 1)], { mode: 'target', targetMb: 0 })).toThrow(code('bad-number'));
  });
  it('crop only the pages with a frame', () => {
    const box = { x: 0.1, y: 0, width: 0.9, height: 1 };
    expect(plan(crop, [doc('a', 3)], { all: false, own: { 2: box } })).toMatchObject({ outputs: [{ boxes: [null, box, null] }] });
    expect(() => plan(crop, [doc('a', 3)])).toThrow(code('nothing-cropped'));
  });
  it('fill in only changed answers', () => {
    const field = { key: 'a', name: 'a', label: 'a', type: 'text' as const, page: 1, answer: 'old', options: [], index: 0, multiline: false, secret: false, open: false, readOnly: false, required: false, x: 0, y: 0, width: 1, height: 1 };
    expect(() => plan(fillForms, [doc('a', 1)])).toThrow(code('reading-fields'));
    expect(() => plan(fillForms, [doc('a', 1)], { fields: [] })).toThrow(code('no-fields'));
    expect(() => plan(fillForms, [doc('a', 1)], { fields: [field], answers: { a: 'old' } })).toThrow(code('nothing-filled'));
    expect(plan(fillForms, [doc('a', 1)], { fields: [field], answers: { a: 'new' } })).toMatchObject({ outputs: [{ answers: { a: 'new' }, lock: false }] });
  });
});
