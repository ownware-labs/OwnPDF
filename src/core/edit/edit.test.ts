import { describe, expect, it } from 'vitest';
import { block as lines, pageOf, typed } from '../../../tests/typed.ts';
import type { Letter } from '../layout/page.ts';
import type { TextMark } from '../marks.ts';
import { blocksOf, groundOf, spaceOf, textOf, type BlockEdit, type TextBlock } from './blocks.ts';
import { isStuck, judge, replacedWords } from './check.ts';
import { flowOf, otherWords, type Flow, type Fonts } from './flow.ts';
import { gapFor, lineToMeasure } from './gap.ts';
import { changeBlock, choose, chosenEdit, editOf, newTextEditOptions, plainEdit, planTextEdit, redoEdit, resetBlock, undoEdit, type TextEditOptions } from './options.ts';
import { signsOf } from './signs.ts';

const white = () => '#ffffff';
const textsOn = (letters: Letter[]) => blocksOf(pageOf(letters), white);
const only = (letters: Letter[]): TextBlock => {
  const found = textsOn(letters);
  expect(found).toHaveLength(1);
  return found[0]!;
};

describe('the texts of a page', () => {
  it('joins the lines of a paragraph and takes a hyphen away', () => {
    const [block] = textsOn(lines(['The quick brown fox jumps over the la-', 'zy dog and runs away from the farmer in', 'the field.'], 50, 100));
    expect(block!.text).toBe('The quick brown fox jumps over the lazy dog and runs away from the farmer in the field.');
    expect(block!.lines.map((line) => line.glue)).toEqual(['-', ' ', ' ']);
    expect(block!.step).toBeCloseTo(12);
  });
  it('joins Chinese lines without a space', () => {
    expect(only(lines(['这是第一行文字内容比较长一些', '第二行文字'], 50, 100)).text).toBe('这是第一行文字内容比较长一些第二行文字');
  });
  it('keeps the parts of a line with a wide gap apart', () => {
    expect(textsOn([...typed('Total', 50, 100), ...typed('120.00', 300, 100)]).map((block) => block.text)).toEqual(['Total', '120.00']);
  });
  it('keeps a list sign apart from its text', () => {
    const found = textsOn([...typed('•', 50, 100), ...lines(['First point that goes on for a while and', 'a second line'], 65, 100)]);
    expect(found.map((block) => block.text)).toEqual(['•', 'First point that goes on for a while and a second line']);
  });
  it('leaves out letters that nobody can see', () => {
    expect(textsOn(typed('from a scan', 50, 100, { hidden: true }))).toEqual([]);
  });
  it('gives one line the place up to the next text beside it', () => {
    const [left, right] = textsOn([...typed('Name', 50, 100), ...typed('Amount', 300, 100)]);
    expect(left!.to).toBeCloseTo(296);
    expect(right!.to).toBeGreaterThan(400);
  });
  it('finds the color behind a text', () => {
    const data = new Uint8ClampedArray(4 * 4 * 4).fill(255);
    for (let i = 0; i < 40; i += 4) data.set([10, 20, 30, 255], i);
    expect(groundOf({ width: 4, height: 4, data }, { x: 0, y: 0, right: 4, bottom: 4 }, 1)).toBe('#0a141e');
  });
  it('writes the text of lines as a person would', () => {
    expect(textOf(only(typed('Two words', 50, 100)).lines)).toBe('Two words');
  });
});

describe('the letters that stay', () => {
  const block = only(typed('Invoice 2023', 50, 100));
  it('keeps the letters before and after the change', () => {
    const signs = signsOf(block, 'Invoice 2024');
    expect(signs.filter((sign) => !sign.from).map((sign) => sign.text)).toEqual([' ', '4']);
    expect(signs.at(-1)!.like.text).toBe('3');
  });
  it('gives new letters the look of those that they replace', () => {
    const mixed = only([...typed('Total ', 50, 100), ...typed('red', 80, 100, { color: '#ff0000' })]);
    const signs = signsOf(mixed, 'Total blue');
    expect(signs.slice(-4).every((sign) => sign.like.style.color === '#ff0000')).toBe(true);
  });
});

/** The letters are as wide as those of the test page. The font has all letters but those in "missing". */
const fonts = (missing = ''): Fonts => ({
  place: (letter) => ({ x: letter.x, wide: letter.right - letter.x }),
  room: (text, like) => (missing.includes(text) && text.trim() ? null : (/[\u2e80-\uffef]/.test(text) ? 1 : 0.5) * like.style.size),
  other: (word, like) => 0.6 * word.length * like.style.size,
});
const change = (block: TextBlock, patch: Partial<BlockEdit>): BlockEdit => ({ ...plainEdit(1, block), ...patch });
const written = (flow: Flow): string[] => flow.lines.map((line) => line.items.map((item) => item.text).join('').trimEnd());

describe('setting a changed text', () => {
  const long = ['The first line of this text is here and it', 'goes on in the second line with more words', 'and it ends in the third line.'];
  const block = only(lines(long, 50, 100));

  it('writes nothing for a text that is the same', () => {
    expect(flowOf(change(block, {}), fonts())).toMatchObject({ lines: [], gone: [] });
  });
  it('writes only the line with the change, when the others keep their words', () => {
    const flow = flowOf(change(block, { text: block.text.replace('more', 'most') }), fonts());
    expect(flow.gone).toEqual([1]);
    expect(written(flow)).toEqual(['goes on in the second line with most words']);
    expect(flow.lines[0]!.base).toBeCloseTo(112);
  });
  it('moves the words to the next lines when a line gets too long', () => {
    const flow = flowOf(change(block, { text: block.text.replace('second line', 'second and much longer line') }), fonts());
    expect(flow.gone).toEqual([1, 2]);
    expect(written(flow)).toEqual(['goes on in the second and much longer line', 'with more words and it ends in the third', 'line.']);
    expect(flow.lines.map((line) => Math.round(line.base))).toEqual([112, 124, 136]);
    expect(flow.lines.every((line) => line.right <= block.to + 1)).toBe(true);
  });
  it('takes the last line away when the text gets shorter', () => {
    const flow = flowOf(change(block, { text: long[0]! }), fonts());
    expect(flow.gone).toEqual([1, 2]);
    expect(flow.lines).toEqual([]);
  });
  it('takes everything away for an empty text', () => {
    expect(flowOf(change(block, { text: '' }), fonts())).toMatchObject({ lines: [], gone: [0, 1, 2] });
  });
  it('starts a new line where the user does', () => {
    const flow = flowOf(change(block, { text: block.text.replace('here and', 'here\nand') }), fonts());
    expect(written(flow).slice(0, 2)).toEqual(['The first line of this text is here', 'and it goes on in the second line with']);
  });
  it('writes a word with a missing letter in another font as a whole', () => {
    const edit = change(block, { text: block.text.replace('third', 'żółty') });
    expect(otherWords(edit, fonts('żół').room).map((word) => word.text)).toEqual(['żółty']);
    const flow = flowOf(edit, fonts('żół'));
    expect(flow.lines[0]!.items.filter((item) => item.kind === 'other').map((item) => item.text)).toEqual(['żółty']);
    expect(flow.gone).toEqual([2]);
  });
  it('moves a text without a change of its letters', () => {
    const flow = flowOf(change(block, { dx: 10, dy: -20 }), fonts());
    expect(flow.gone).toEqual([0, 1, 2]);
    expect(written(flow)).toEqual(long.map((line) => line.replaceAll(' ', '')));
    expect(flow.lines[0]).toMatchObject({ x: 60, base: 80 });
  });
  it('makes a text larger from its top on', () => {
    const flow = flowOf(change(only(typed('Title', 50, 100)), { size: 20 }), fonts());
    expect(flow.lines[0]!.base).toBeCloseTo(108);
    expect(flow.lines[0]!.right).toBeCloseTo(100);
    expect(flow.scale).toBe(2);
  });
  it('keeps the end of a text at the right side', () => {
    const right = textsOn([...lines(long, 50, 100), ...typed('Page 3 of 9', 265 - 55, 200)]).at(-1)!;
    expect(right).toMatchObject({ text: 'Page 3 of 9', align: 'right' });
    const flow = flowOf(change(right, { text: 'Page 3 of 10' }), fonts());
    expect(flow.lines[0]!.right).toBeCloseTo(265);
    expect(flow.lines[0]!.x).toBeCloseTo(205);
  });
  it('fills the lines of a justified text up to their end', () => {
    const wide = (text: string, base: number, right: number): Letter[] => {
      const words = text.split(' ');
      const gap = (right - 50 - words.join('').length * 5) / (words.length - 1);
      let x = 50;
      return words.flatMap((word) => { const out = typed(word, x, base); x += word.length * 5 + gap; return out; });
    };
    const full = only([...wide('one two three four five six seven', 100, 230), ...wide('eight nine ten eleven twelve abc', 112, 230), ...typed('the end of it', 50, 124)]);
    expect(full.justified).toBe(true);
    expect(spaceOf(full)).toBeCloseTo(0.5);
    const flow = flowOf(change(full, { text: full.text.replace('ten', 'xyz') }), fonts());
    expect(flow.lines[0]!.right).toBeCloseTo(230);
  });
  it('breaks a Chinese text between its signs, but not before a comma', () => {
    const chinese = only(lines(['一二三四五六七八九十', '甲乙丙'], 50, 100));
    const flow = flowOf(change(chinese, { text: '一二三四五六七八九加，十甲乙丙' }), fonts());
    expect(written(flow)).toEqual(['一二三四五六七八九', '加，十甲乙丙']);
  });
});

describe('the state of the editor', () => {
  const block = only(typed('Invoice', 50, 100));
  const page = { width: 595, height: 842 };
  const start: TextEditOptions = { ...newTextEditOptions(), ...choose({ page: 1, block }, true) };
  const after = (state: TextEditOptions, patch: Partial<TextEditOptions>): TextEditOptions => ({ ...state, ...patch });

  it('takes the typing in one text as one step', () => {
    let state = start;
    for (const text of ['Invoice ', 'Invoice 2', 'Invoice 24']) state = after(state, changeBlock(state, { text }, page));
    expect(state.past).toHaveLength(1);
    state = after(state, undoEdit(state));
    expect(state.edits).toEqual([]);
    state = after(state, redoEdit(state));
    expect(chosenEdit(state)!.text).toBe('Invoice 24');
  });
  it('forgets a change that gives the old text again', () => {
    const state = after(start, changeBlock(start, { text: 'x' }, page));
    expect(changeBlock(state, { text: 'Invoice' }, page).edits).toEqual([]);
    expect(resetBlock(state).edits).toEqual([]);
  });
  it('keeps a text on the page and its size in reason', () => {
    const state = after(start, changeBlock(start, { dx: 9999, dy: -9999, size: 9999 }, page));
    const edit = editOf(state.edits, 1, block);
    expect(block.right + edit.dx).toBeCloseTo(595);
    expect(block.y + edit.dy).toBeCloseTo(0);
    expect(edit.size).toBe(400);
  });
  it('plans only real changes', () => {
    const input = { docs: [{ id: 'a', name: 'a.pdf' }] as never, items: [], outName: null, suffix: 'edited', lang: 'en' as const };
    expect(() => planTextEdit({ ...input, options: start })).toThrow('no-text-changed');
    const state = after(start, changeBlock(start, { text: 'Bill' }, page));
    expect(planTextEdit({ ...input, options: state })).toMatchObject({ kind: 'edit-text', outputs: [{ name: 'a edited.pdf', only: null }] });
    expect(() => planTextEdit({ ...input, options: { ...state, said: [{ page: 1, code: 'text-stuck', detail: 'Invoice' }] } })).toThrow('text-stuck');
  });
});

describe('the check of a changed page', () => {
  const page = (...dark: [number, number][]) => {
    const data = new Uint8ClampedArray(40 * 40 * 4).fill(255);
    for (const [x, y] of dark) for (let dx = 0; dx < 6; dx += 1) for (let dy = 0; dy < 6; dy += 1) data.set([0, 0, 0], ((y + dy) * 40 + x + dx) * 4);
    return { width: 40, height: 40, data };
  };
  const area = { x: 0, y: 0, right: 12, bottom: 12 };
  const result = { areas: [area], lines: [{ area, text: 'A' }], fresh: [area] };
  const letters = typed('A', 2, 10);
  it('accepts a change that a reader finds, and that touches nothing else', () => expect(judge(page(), page([3, 3]), 1, letters, result)).toBe('fine'));
  it('calls a letter weak that leaves nothing on the page, or that a reader does not find', () => {
    expect(judge(page(), page(), 1, letters, result)).toBe('weak');
    expect(judge(page(), page([3, 3]), 1, [], result)).toBe('weak');
  });
  it('sees a change beside the text, and leaves the pictures as they are', () => {
    const [old, now] = [page([3, 3]), page([3, 3], [25, 25])];
    expect(judge(old, now, 1, letters, result)).toBe('spoiled');
    expect(old).toEqual(page([3, 3]));
  });
  it('tries the bundled fonts once', () => expect([isStuck('weak', false), isStuck('weak', true), isStuck('spoiled', false), isStuck('fine', true)]).toEqual([false, true, true, false]));
  it('names some of the words that another font wrote, but not when the user chose it', () => {
    const marks = 'one two three four five six seven one'.split(' ').map((text) => ({ text }) as TextMark);
    expect(replacedWords([{ font: 'own' }], [{ marks }])).toBe('one, two, three, four, five, six …');
    expect(replacedWords([{ font: 'serif' }], [{ marks }])).toBe('');
  });
});

describe('the font of the screen', () => {
  it('gets the width of the longest line, within limits', () => {
    const block = only(lines(['The longest line of this text stands here', 'and a short one'], 50, 100));
    const line = lineToMeasure({ ...block, justified: false });
    expect(line.text).toBe('The longest line of this text stands here');
    // Justified lines have wide spaces, apart from the last one.
    expect(lineToMeasure({ ...block, justified: true }).text).toBe('and a short one');
    expect(gapFor(line, 10, line.text.length * 0.4)).toBeCloseTo(0.1);
    expect([gapFor(line, 10, 0), gapFor(line, 10, 99), gapFor({ text: 'a', x: 0, right: 9 }, 10, 1)]).toEqual([0.3, -0.15, 0]);
  });
});
