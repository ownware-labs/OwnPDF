import { describe, expect, it } from 'vitest';
import { drawnMark, newEditState, placeMark, placePicture, placeSignature, planEdit, stopTyping, changeSettings, type EditState } from './editing.ts';
import { markPath, paintOf, rgbParts } from './markShapes.ts';
import {
  addMarks, boxAround, changeMark, copyMark, copyToPages, emptyDrawing, moveBox, redo, removeMark, resizeMark, selectedMark, textWidth, thinOut, undo, usedMarks,
  type FieldMark, type InkMark, type NewMark, type ShapeMark, type TextMark, type Unit,
} from './marks.ts';
import type { MarkTool } from './tool.ts';

const A4 = { width: 595, height: 842 };
const words = { today: '24 Dec 2026', fields: { text: 'Text', check: 'Check', radio: 'Question', choice: 'List' }, option: 'Choice' };
const rect: NewMark = { kind: 'shape', shape: 'rect', page: 1, x: 10, y: 20, width: 100, height: 50, color: '#ff0000', line: 2, fill: null, opacity: 1, from: [0, 0], to: [1, 1] };
const text = (value: string): NewMark => ({ kind: 'text', page: 1, x: 10, y: 20, width: 0, height: 0, text: value, font: 'sans', bold: false, size: 10, color: '#000000', opacity: 1, angle: 0, align: 'left' });
const one = (mark: NewMark) => selectedMark(addMarks(emptyDrawing, [mark]))!;
const armed = (tool: MarkTool): EditState => ({ ...newEditState(), armed: tool });
const drag = (tool: MarkTool, ...points: Unit[]) => drawnMark(armed(tool), A4, points, words);

describe('a drawing', () => {
  it('goes back and forward, and a new change ends the way forward', () => {
    const two = addMarks(addMarks(emptyDrawing, [rect]), [text('a')]);
    const back = undo(two);
    expect(back.marks).toHaveLength(1);
    expect(redo(back).marks).toEqual(two.marks);
    expect(redo(addMarks(back, [rect])).marks).toHaveLength(2);
    expect(undo(undo(undo(two))).marks).toEqual([]);
  });
  it('undoes typed letters together, but not two different changes', () => {
    let drawing = addMarks(emptyDrawing, [text('')]);
    for (const value of ['H', 'Hi']) drawing = changeMark(drawing, 'm1', { text: value }, 'type');
    drawing = changeMark(drawing, 'm1', { size: 20 }, 'size');
    drawing = undo(drawing);
    expect(drawing.marks[0]).toMatchObject({ text: 'Hi', size: 10 });
    expect(undo(drawing).marks[0]).toMatchObject({ text: '' });
  });
  it('never uses an id again', () => {
    const drawing = addMarks(removeMark(addMarks(emptyDrawing, [rect]), 'm1'), [rect]);
    expect(drawing.marks[0]!.id).toBe('m2');
  });
  it('copies a mark beside itself and to all other pages', () => {
    const start = addMarks(emptyDrawing, [rect]);
    expect(copyMark(start, 'm1', A4).marks[1]).toMatchObject({ x: 22, y: 32 });
    const all = copyToPages(start, 'm1', [A4, { width: 60, height: 60 }, A4]);
    expect(all.marks.map((mark) => mark.page)).toEqual([1, 2, 3]);
    expect(all.marks[1]).toMatchObject({ x: 0, y: 10 });
    expect(all.selected).toBe('m1');
  });
  it('leaves out text without letters', () => expect(usedMarks(addMarks(emptyDrawing, [text(' \n'), text('a')]))).toHaveLength(1));
});

describe('moving and resizing', () => {
  it('stays on the page', () => {
    expect(moveBox({ x: 10, y: 10, width: 100, height: 50 }, -50, 9999, A4)).toEqual({ x: 0, y: 792, width: 100, height: 50 });
    expect(resizeMark(one(rect), 9999, 1, A4)).toMatchObject({ width: 585, height: 4 });
  });
  it('gives text larger letters', () => {
    const mark = one(text('Hello')) as TextMark;
    const large = resizeMark(mark, mark.width * 2, mark.height * 2, A4) as TextMark;
    expect(large.size).toBe(20);
    expect(large.width).toBeCloseTo(mark.width * 2);
  });
  it('resizes a straight pen line, which has no height', () => {
    const line = one({ kind: 'ink', page: 1, x: 10, y: 10, width: 100, height: 0, strokes: [[[0, 0], [1, 0]]], color: '#000000', line: 2, opacity: 1 });
    expect(resizeMark(line, 200, 30, A4)).toMatchObject({ width: 200, height: 0 });
    expect(resizeMark({ ...line, width: 0 }, 200, 30, A4)).toMatchObject({ width: 0, height: 0 });
  });
  it('knows the width of letters', () => {
    expect(textWidth({ text: 'Hi', font: 'sans', bold: false, size: 1000 })).toBe(944);
    expect(textWidth({ text: 'a\n合同', font: 'sans', bold: false, size: 10 })).toBe(20);
  });
});

describe('a drag on the page', () => {
  it('makes a shape of any direction', () => {
    expect(drag('rect', [200, 100], [100, 50])).toMatchObject({ x: 100, y: 50, width: 100, height: 50 });
    expect(drag('arrow', [200, 100], [100, 150])).toMatchObject({ from: [1, 0], to: [0, 1] });
  });
  it('gives a click a normal size, inside the page', () => expect(drag('rect', [2, 2], [2, 2])).toMatchObject({ x: 0, y: 0, width: 120, height: 70 }));
  it('writes the date, and opens an empty text for typing', () => {
    expect(drag('date', [50, 50])).toMatchObject({ kind: 'text', text: '24 Dec 2026' });
    const state = placeMark(armed('text'), drag('text', [50, 50])!);
    expect(state).toMatchObject({ armed: null, typing: 'm1' });
    expect(stopTyping(state).drawing.marks).toEqual([]);
  });
  it('keeps some tools ready, and gives each field its own name', () => {
    let state = armed('field-check');
    for (let i = 0; i < 2; i += 1) state = placeMark(state, drawnMark(state, A4, [[50, 50]], words)!);
    expect(state.armed).toBe('field-check');
    expect(state.drawing.marks.map((mark) => (mark as FieldMark).name)).toEqual(['Check 1', 'Check 2']);
  });
  it('keeps pen points as shares of a box, without points that are too near', () => {
    const { strokes, ...box } = boxAround([thinOut([[0, 0], [0.5, 0], [10, 0], [10, 20]], 1.5)]);
    expect(box).toEqual({ x: 0, y: 0, width: 10, height: 20 });
    expect(strokes).toEqual([[[0, 0], [1, 0], [1, 1]]]);
  });
});

describe('settings', () => {
  it('stay for the next mark of the same kind, but the words do not', () => {
    let state = placeMark(armed('text'), drag('text', [50, 50])!);
    state = changeSettings(state, { text: 'Hello' });
    state = changeSettings(state, { size: 30 });
    expect(state.styles.text).toMatchObject({ size: 30 });
    expect(state.styles.text).not.toHaveProperty('text');
    expect(state.styles.shape).not.toHaveProperty('size');
  });
  it('keep a line and a letter at a size that somebody can see', () => {
    const state = armed('rect');
    const line = (value: number) => changeSettings(state, { line: value }).styles.shape.line;
    expect([line(0.5), line(900), line(0), line(NaN)]).toEqual([0.5, 60, 2, 2]);
    const size = (value: number) => changeSettings(armed('text'), { size: value }).styles.text.size;
    expect([size(1), size(900), size(0.5), size(NaN)]).toEqual([1, 400, 14, 14]);
  });
});

describe('signatures and pictures', () => {
  it('fit on the page', () => {
    const place = (strokes: Unit[][], width: number, height: number) => selectedMark(placeSignature(newEditState(), A4, { kind: 'ink', strokes, width, height, color: '#000000' }, 170).drawing)!;
    expect(place([[[0, 0], [1, 1]]], 340, 100)).toMatchObject({ width: 170, height: 50, x: 212.5 });
    const dot = place([[[0, 0]]], 0, 0);
    expect([dot.x, dot.y, dot.width, dot.height].every(Number.isFinite)).toBe(true);
    const wide = selectedMark(placePicture(newEditState(), A4, { asset: 'a', src: 's', width: 4000, height: 1000 }).drawing)!;
    expect(wide).toMatchObject({ kind: 'picture', multiply: false, width: 297.5 });
  });
});

describe('paths', () => {
  it('draws shapes and pen lines', () => {
    expect(markPath(one(rect) as ShapeMark)).toBe('M10 20L110 20L110 70L10 70Z');
    expect(markPath({ ...one(rect), shape: 'line', from: [0, 1], to: [1, 0] } as ShapeMark)).toBe('M10 70L110 20');
    expect(markPath({ ...one(rect), kind: 'ink', strokes: [[[0, 0]]] } as unknown as InkMark)).toBe('M10 20L10.01 20');
  });
  it('gives a highlight no line and mixes it with the page', () => expect(paintOf({ ...one(rect), shape: 'highlight' } as ShapeMark)).toEqual({ stroke: null, line: 0, fill: '#ff0000', opacity: 1, multiply: true }));
  it('reads colours', () => expect(rgbParts('#ff0033')).toEqual([1, 0, 0.2]));
});

describe('the plan of the editor', () => {
  const docs = [{ id: 'a', name: 'a.pdf', size: 1, kind: 'pdf' as const, format: 'pdf' as const, guard: 'none' as const, printable: true, pages: [A4] }];
  const planOf = (...marks: NewMark[]) => planEdit({ docs, items: [], options: { ...newEditState(), drawing: addMarks(emptyDrawing, marks) }, outName: null, suffix: 'edited', lang: 'en' });
  const field = (over: Partial<FieldMark>): NewMark => ({ kind: 'field', field: 'text', page: 1, x: 0, y: 0, width: 100, height: 20, name: 'Name', options: [], multiline: false, required: false, ...over });
  it('needs a mark', () => expect(() => planOf(text(''))).toThrow(expect.objectContaining({ code: 'nothing-added' })));
  it('gives fields different names without a dot', () => {
    const plan = planOf(field({ name: 'a.b' }), field({ name: 'a b' }), field({ name: ' ' }));
    expect(plan.kind === 'stamp' && plan.outputs[0]!.marks.map((mark) => (mark as FieldMark).name)).toEqual(['a b', 'a b 1', 'Field']);
  });
  it('needs two different choices in a list', () => expect(() => planOf(field({ field: 'choice', options: ['A', ' A', ''] }))).toThrow(expect.objectContaining({ code: 'field-options' })));
});
