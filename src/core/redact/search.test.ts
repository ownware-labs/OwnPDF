import { describe, expect, it } from 'vitest';
import type { Area, Letter, Style } from '../layout/page.ts';
import { findOn, newAreas, wordsBetween } from './search.ts';
import { isIn, letterArea } from './touch.ts';

const style: Style = { size: 10, font: 'Sans', bold: false, italic: false, color: '#000000', hidden: false };
/** Every letter is 5 points wide. */
const line = (text: string, x: number, base: number, angle = 0): Letter[] => {
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
  return Array.from(text).map((letter, i) => ({ text: letter, x: x + i * 5 * cos, right: x + i * 5 * cos + 5, base: base - i * 5 * sin, angle, style }));
};
/** The text that the areas take away. */
const taken = (letters: Letter[], areas: Area[]): string => letters.filter((letter) => isIn(letter, areas)).map(({ text }) => text).join('');
const find = (letters: Letter[], text: string, whole = false) => findOn(letters, { kind: 'text', text, whole }).map((areas) => taken(letters, areas));

describe('a search', () => {
  it('finds every place, and takes only these letters away', () => {
    const page = [...line('Ann met Anna and ann.', 50, 100), ...line('Annex', 50, 112)];
    expect(find(page, 'ann')).toEqual(['Ann', 'Ann', 'ann', 'Ann']);
    expect(find(page, 'ann', true)).toEqual(['Ann', 'ann']);
    expect(find(page, 'zoe')).toEqual([]);
    expect(find(page, '  ')).toEqual([]);
  });
  it('goes on in the next line', () => {
    const page = [...line('signed by John', 50, 100), ...line('Smith in Ipoh', 50, 112), ...line('for infor-', 50, 124), ...line('mation only', 50, 136)];
    const [areas] = findOn(page, { kind: 'text', text: 'john smith', whole: false });
    expect([areas!.length, taken(page, areas!)]).toEqual([2, 'JohnSmith']);
    expect(find(page, 'information')).toEqual(['infor-mation']);
  });
  it('does not mix two columns', () => {
    const page = [...line('left one', 50, 100), ...line('right one', 300, 100), ...line('two', 50, 112), ...line('two', 300, 112)];
    expect(find(page, 'one two')).toEqual(['onetwo', 'onetwo']);
    expect(find(page, 'one right')).toEqual([]);
  });
  it('reads letters that look alike, and signs that have a meaning in a pattern', () => {
    expect(find(line('ＡＢＣ (1+1) o\ufb03ce', 50, 100), 'abc (1+1)')).toEqual(['ＡＢＣ (1+1)']);
    expect(find(line('an o\ufb03ce here', 50, 100), 'office')).toEqual(['o\ufb03ce']);
    expect(find(line('张伟住在吉隆坡', 50, 100), '张伟', true)).toEqual(['张伟']);
  });
  it('finds turned text', () => {
    const page = line('SECRET plan', 100, 400, 90);
    const [[area]] = findOn(page, { kind: 'text', text: 'secret', whole: false }) as [[Area]];
    expect(taken(page, [area])).toBe('SECRET');
    expect(area.bottom - area.y).toBeCloseTo(30);
  });
  it.each([
    ['email', 'Write to ann.lee+x@mail.example.com, or call.', ['ann.lee+x@mail.example.com']],
    ['number', 'Call +60 12-345 6789 or 03-2141 1234 today', ['+6012-3456789', '03-21411234']],
    ['number', 'IC 900101-14-5678, account 1234567890', ['900101-14-5678', '1234567890']],
    ['number', 'On 2026-12-25 or 25/12/2026 for 1,234,567.89 at 12.50', []],
    ['link', 'See www.example.com/a?b and http://x.my now', ['www.example.com/a?b', 'http://x.my']],
  ] as const)('knows the form of %s in "%s"', (kind, text, wanted) => {
    const page = line(text, 20, 100);
    expect(findOn(page, { kind }).map((areas) => taken(page, areas).replaceAll(' ', ''))).toEqual(wanted);
  });
  it('does not mark a place two times', () => {
    const area = { x: 10, y: 10, right: 50, bottom: 20 };
    expect(newAreas([area, { ...area, right: 60 }], [area])).toEqual([{ ...area, right: 60 }]);
  });
});

describe('the pointer', () => {
  const page = [...line('one two three', 50, 100), ...line('four five six', 50, 112), ...line('seven eight', 50, 124)];
  const pick = (from: [number, number], to: [number, number]) => { const areas = wordsBetween(page, from, to)!; return [areas.length, taken(page, areas).replaceAll(' ', '')]; };
  it('takes the word under a click', () => {
    expect(pick([75, 97], [75, 97])).toEqual([1, 'two']);
    expect(pick([400, 300], [400, 300])).toEqual([0, '']);
  });
  it('takes whole words on one line', () => expect(pick([60, 97], [80, 99])).toEqual([1, 'onetwo']));
  it('takes the text between two points, down or up', () => {
    expect(pick([95, 97], [60, 121])).toEqual([3, 'threefourfivesixseven']);
    expect(pick([60, 121], [95, 97])).toEqual([3, 'threefourfivesixseven']);
  });
  it('says when there is no text', () => expect(wordsBetween([], [0, 0], [9, 9])).toBe(null));
});

it('the area of a line does not touch the lines above and below', () => {
  const [above, middle, below] = [line('gjpq', 50, 100), line('gjpq', 50, 111), line('AbdÅ', 50, 122)];
  const areas = middle.map(letterArea);
  expect(taken([...above, ...middle, ...below], areas)).toBe('gjpq');
});
