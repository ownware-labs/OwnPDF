import { describe, expect, it } from 'vitest';
import type { Point } from '../matrix.ts';
import { linesIn, type PathPoint } from './drawnLines.ts';
import { angleOf, lettersOf, styleOf, type RawSign, type RawStyle } from './signs.ts';

const raw: RawStyle = { matrix: [1, 0, 0, -1, 0, 0], size: 12, font: 'ABCDEF+Serif', weight: 400, slanted: false, color: [255, 0, 10], hidden: false };
const style = styleOf(raw);
const sign = (index: number, text: string, x: number, extra: Partial<RawSign> = {}): RawSign => ({ index, code: text.codePointAt(0)!, at: [x, 100], box: { x, y: 90, right: x + 6, bottom: 102 }, angle: 0, style, ...extra });

describe('the style of a letter', () => {
  it('comes from the numbers of the engine and the name of the font', () => {
    expect(style).toEqual({ size: 12, font: 'Serif', color: '#ff000a', bold: false, italic: false, hidden: false });
    expect(styleOf({ ...raw, font: 'Sans-BoldOblique', matrix: [2, 0, 0, -2, 0, 0], color: null })).toMatchObject({ size: 24, bold: true, italic: true, color: '#000000' });
  });
  it('has the angle of its line', () => expect([angleOf([1, 0, 0, -1, 0, 0]), angleOf([0, -1, -1, 0, 0, 0])]).toEqual([0, 90]));
});

describe('the letters of a page', () => {
  it('are one when the font writes them with one sign', () =>
    expect(lettersOf([sign(0, 'f', 50), sign(1, 'i', 50), sign(2, 'x', 56)]).map(({ text, x }) => [text, x])).toEqual([['fi', 50], ['x', 56]]));
  it('keep the start of the font when it is not their edge', () => {
    expect(lettersOf([sign(0, 'j', 50, { box: { x: 48, y: 90, right: 54, bottom: 102 } })])[0]).toMatchObject({ x: 48, origin: 50 });
    expect(lettersOf([sign(0, 'j', 50)])[0]).not.toHaveProperty('origin');
  });
  it('have a hyphen where the engine marks the end of a line', () => expect(lettersOf([sign(0, '\u0002', 50)])[0]!.text).toBe('-'));
  it('have a length along a turned line', () => {
    const [letter] = lettersOf([sign(0, 'a', 50, { angle: 90, box: { x: 38, y: 94, right: 50, bottom: 100 } })]);
    expect(letter!.right - letter!.x).toBeCloseTo(6);
  });
});

describe('the lines of a drawing', () => {
  const path = (...points: Point[]): PathPoint[] => points.map((point, i) => ({ point, kind: i ? 'line' : 'move', close: i === points.length - 1 }));
  const box = (x: number, y: number, right: number, bottom: number) => path([x, y], [right, y], [right, bottom], [x, bottom]);
  it('are the level and upright strokes', () => {
    expect(linesIn(box(10, 10, 90, 40), true)).toHaveLength(4);
    expect(linesIn(path([10, 10], [90, 60]), true)).toEqual([]);
  });
  it('are also very thin filled boxes', () => {
    expect(linesIn([...box(10, 10, 90, 11), ...box(10, 10, 12, 60)], false)).toEqual([{ x: 10, right: 90, y: 10.5, bottom: 10.5 }, { x: 11, right: 11, y: 10, bottom: 60 }]);
    expect(linesIn(box(10, 10, 90, 40), false)).toEqual([]);
  });
});
