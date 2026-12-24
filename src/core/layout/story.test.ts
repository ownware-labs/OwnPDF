import { describe, expect, it } from 'vitest';
import { block, grid, pageOf, typed } from '../../../tests/typed.ts';
import { plain } from './lines.ts';
import type { Letter, PageText } from './page.ts';
import { flowOf, storyOf, type Block, type Table } from './story.ts';

const story = (...pages: PageText[]) => storyOf(pages, { withoutEdges: true });
const show = (item: Block): string => (item.kind === 'paragraph' ? `${item.paragraph.heading ? '#'.repeat(item.paragraph.heading) + ' ' : ''}${item.paragraph.marker ? `[${item.paragraph.marker.text}] ` : ''}${plain(item.paragraph.runs)}` : item.kind);
const texts = (...pages: PageText[]) => story(...pages).pages.map((page) => page.blocks.map(show));
const table = (page: PageText): Table => {
  const found = story(page).pages[0]!.blocks.find((item) => item.kind === 'table');
  if (found?.kind !== 'table') throw new Error('no table');
  return found.table;
};
const cells = ({ cells: list }: Table) => list.map(({ row, col, paragraphs }) => [row, col, paragraphs.map((item) => plain(item.runs)).join('/')]);
const LONG = 'These are ordinary words that fill the whole line up to its right end';

describe('paragraphs', () => {
  it('joins the lines of a paragraph and starts a new one after a gap', () =>
    expect(texts(pageOf([...block([LONG, 'and go on here.'], 50, 100), ...typed('A new paragraph', 50, 140)]))[0]).toEqual([`${LONG} and go on here.`, 'A new paragraph']));
  it('makes a divided word whole again', () => expect(texts(pageOf(block(['These are ordinary words that fill the whole line in this para-', 'graph of the text.'], 50, 100)))[0]![0]).toContain('in this paragraph of'));
  it('joins Chinese lines without a space', () => expect(texts(pageOf(block(['双方同意按照本合同的条款履行各自的义务任何一方', '不得修改本合同。'], 50, 100)))[0]).toEqual(['双方同意按照本合同的条款履行各自的义务任何一方不得修改本合同。']));
  it('finds headings by their size', () => expect(texts(pageOf([...typed('Large title', 50, 60, { size: 20 }), ...typed('Part one', 50, 90, { size: 14 }), ...block([LONG, LONG], 50, 120)]))[0]!.slice(0, 2)).toEqual(['# Large title', '## Part one']));
  it('reads list signs, and keeps the number of a heading in its text', () =>
    expect(texts(pageOf([...typed('1. Start', 50, 60, { size: 16 }), ...block(['1. First', '2. Second'], 50, 100), ...typed('• Point', 50, 150)]))[0]).toEqual(['# 1. Start', '[1.] First', '[2.] Second', '[•] Point']));
  it('knows raised letters', () => {
    const letters = [...typed('H', 50, 100), ...typed('2', 55, 102, { size: 6 }), ...typed('O', 58, 100)];
    const [first] = story(pageOf(letters)).pages[0]!.blocks;
    expect(first?.kind === 'paragraph' && first.paragraph.runs.map((run) => [run.text, run.raise])).toEqual([['H', null], ['2', 'down'], ['O', null]]);
  });
  it('reads text on its side after the other text', () => {
    // Upwards, as on the edge of a chart. The length of each letter goes along the line.
    const side: Letter[] = Array.from('Side').map((text, i) => ({ text, x: 40, right: 45, base: 300 - i * 5, angle: 90, style: typed('a', 0, 0)[0]!.style }));
    expect(texts(pageOf([...side, ...typed('Normal text', 50, 100)]))[0]).toEqual(['Normal text', 'Side']);
  });
});

describe('columns', () => {
  const left = Array.from({ length: 8 }, (_, i) => `left words number ${i} fill this narrow column`);
  const right = left.map((line) => line.replace('left', 'right'));
  it('reads the left column to its end before the right one', () => {
    const [flow] = flowOf(story(pageOf([...block(left, 40, 100), ...block(right, 310, 100)])));
    const text = show(flow!);
    expect(text.indexOf('left words number 7')).toBeLessThan(text.indexOf('right words number 0'));
  });
  it('joins a paragraph that goes on over the page end', () => {
    const flow = flowOf(story(pageOf(block([LONG, `${LONG},`], 50, 760)), pageOf(typed('which end here.', 50, 80))));
    expect(flow.map(show)).toEqual([`${LONG} ${LONG}, which end here.`]);
  });
});

describe('tables', () => {
  const xs = [50, 150, 250], ys = [100, 120, 140];
  const words = [...typed('Item', 55, 114), ...typed('Price', 155, 114), ...typed('Paper', 55, 134), ...typed('4.50', 155, 134)];
  it('reads a table with lines', () => {
    const found = table(pageOf(words, { rules: grid(xs, ys) }));
    expect(found).toMatchObject({ ruled: true, rows: 2, xs, ys });
    expect(cells(found)).toEqual([[0, 0, 'Item'], [0, 1, 'Price'], [1, 0, 'Paper'], [1, 1, '4.50']]);
  });
  it('joins cells when a line between them is missing', () => {
    const rules = grid(xs, ys).filter((rule) => rule.x !== 150 || rule.right !== 150).concat({ x: 150, right: 150, y: 120, bottom: 140 });
    expect(table(pageOf(words, { rules })).cells[0]).toMatchObject({ row: 0, col: 0, rows: 1, cols: 2 });
  });
  it('reads a table without lines and sets numbers to the right', () => {
    const rows = [['Item', 'Count', 'Price'], ['Paper', '1,200', '45.50'], ['Ink', '3', '1,190.00'], ['Folder', '15', '12.25']];
    const letters = rows.flatMap(([a, b, c], i) => [...typed(a!, 50, 100 + i * 14), ...typed(b!, 250 - b!.length * 5, 100 + i * 14), ...typed(c!, 400 - c!.length * 5, 100 + i * 14)]);
    const found = table(pageOf(letters));
    expect(found.ruled).toBe(false);
    expect(cells(found).slice(3, 6)).toEqual([[1, 0, 'Paper'], [1, 1, '1,200'], [1, 2, '45.50']]);
    expect(found.cells.filter((cell) => cell.col === 2).map((cell) => cell.paragraphs[0]!.align)).toEqual(['right', 'right', 'right', 'right']);
  });
  it('sees no table in a frame around one text', () => expect(texts(pageOf(typed('A frame', 60, 114), { rules: grid([50, 250], [100, 120]) }))[0]).toEqual(['A frame']));
});

describe('headers and footers', () => {
  const page = (n: number, ...lines: string[]) => pageOf([...typed('Yearly report', 50, 40), ...block(lines, 50, 100), ...typed(`Page ${n}`, 280, 810)]);
  const pages = [page(1, 'The first text.'), page(2, 'The second text.'), page(3, 'The third text.')];
  it('leaves out titles and page numbers that come back', () => expect(texts(...pages)).toEqual([['The first text.'], ['The second text.'], ['The third text.']]));
  it('keeps them when the user wants that', () => expect(storyOf(pages, { withoutEdges: false }).pages[1]!.blocks.map(show)).toEqual(['Yearly report', 'The second text.', 'Page 2']));
  it('keeps a line of the text that comes back at the same place', () => {
    const full = (n: number) => pageOf([...typed(`Paragraph ${n * 25} is the first one on this page, with ordinary words that go`, 50, 80), ...typed('on in a second line.', 50, 92), ...block([LONG, LONG], 50, 120)]);
    for (const [first] of texts(full(1), full(2), full(3))) expect(first).toContain('on in a second line.');
  });
  it('keeps lines that come back when the file has no other text', () => expect(texts(...[1, 2, 3].map((n) => pageOf(typed(`Ticket ${n}`, 50, 40))))).toEqual([['Ticket 1'], ['Ticket 2'], ['Ticket 3']]));
  it('keeps a large title with a number, and leaves out a small one', () => {
    const chapter = (size: number) => [1, 2, 3].map((n) => pageOf([...typed(`Chapter ${n}`, 50, 60, { size }), ...block(['Some text.', 'More text.'], 50, 140)]));
    expect(texts(...chapter(24)).map(([first]) => first)).toEqual(['# Chapter 1', '# Chapter 2', '# Chapter 3']);
    expect(texts(...chapter(10)).flat().join(' ')).not.toContain('Chapter');
  });
  it('leaves out a logo that comes back, and keeps other pictures', () => {
    const logo = { x: 50, y: 20, right: 110, bottom: 50, spot: 0 };
    const withLogo = (n: number) => pageOf(typed(`Text ${'abc'[n]}`, 50, 100), { pictures: [logo, { x: 50, y: 200 + n * 20, right: 250, bottom: 400, spot: 1 }] });
    expect(story(withLogo(0), withLogo(1)).pages.map((item) => item.blocks.flatMap((part) => (part.kind === 'picture' ? [part.spot] : [])))).toEqual([[1], [1]]);
  });
});

describe('pictures', () => {
  it('puts a picture between the texts above and below it', () =>
    expect(texts(pageOf([...typed('Above', 50, 100), ...typed('Below', 50, 400)], { pictures: [{ x: 50, y: 120, right: 250, bottom: 380, spot: 0 }] }))[0]).toEqual(['Above', 'picture', 'Below']));
  it('leaves out a scan behind its text, and keeps a scan alone', () => {
    const scan = { pictures: [{ x: 0, y: 0, right: 595, bottom: 842, spot: 0 }] };
    expect(texts(pageOf(typed('Found by OCR', 50, 100, { hidden: true }), scan), pageOf([], scan))).toEqual([['Found by OCR'], ['picture']]);
  });
});
