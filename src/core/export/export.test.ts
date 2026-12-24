import { describe, expect, it } from 'vitest';
import { block, grid, pageOf, typed } from '../../../tests/typed.ts';
import { rowsOf } from '../layout/lines.ts';
import type { PageText } from '../layout/page.ts';
import { flowOf, storyOf } from '../layout/story.ts';
import { docxParts } from './docx.ts';
import { familyOf } from './fontNames.ts';
import { markdown } from './markdown.ts';
import { cellNumber } from './numbers.ts';
import { isSolid, isWhite } from './pixels.ts';
import { pptxParts } from './pptx.ts';
import { missingText, usedPages } from './target.ts';
import { flowText, placedText } from './text.ts';
import { columnName, sheetsOf, xlsxParts } from './xlsx.ts';
import { esc } from './xml.ts';

const story = (...pages: PageText[]) => storyOf(pages, { withoutEdges: true });
const count = (text: string, part: string) => text.split(part).length - 1;
const names = { table: 'Table', page: 'Page', one: 'Tables' };
const prices = pageOf([
  ...typed('Price list', 50, 60, { size: 16 }), ...typed('Item', 55, 114, { bold: true }), ...typed('Price', 155, 114, { bold: true }), ...typed('A|B', 55, 134), ...typed('RM 1,250.50', 155, 134),
  ...typed('Total', 55, 154), ...typed('0042', 155, 154),
], { rules: grid([50, 150, 250], [100, 120, 140, 160]) });
const list = pageOf(block(['1. First', '2. Second', '• Point', '# no heading'], 50, 100));

describe('text', () => {
  it('writes tables with tabs and lists without empty lines', () => {
    expect(flowText(flowOf(story(prices)))).toBe('Price list\n\nItem\tPrice\nA|B\tRM 1,250.50\nTotal\t0042\n');
    expect(flowText(flowOf(story(list)))).toBe('1. First\n2. Second\n• Point\n\n# no heading\n');
  });
  it('keeps the places with spaces', () => {
    const page = pageOf([...typed('Left', 50, 100), ...typed('Right', 150, 100), ...typed('中文', 50, 112), ...typed('End', 150, 112), ...typed('Far', 50, 148)]);
    expect(placedText(page, rowsOf(page.letters, []))).toBe('Left                Right\n中文                End\n\n\nFar');
  });
});

describe('Markdown', () => {
  it('writes headings and tables, and protects signs', () => expect(markdown(flowOf(story(prices)))).toBe('# Price list\n\n| **Item** | **Price** |\n| --- | --- |\n| A\\|B | RM 1,250.50 |\n| Total | 0042 |\n'));
  it('writes lists and protects the start of a line', () => expect(markdown(flowOf(story(list)))).toBe('1. First\n2. Second\n- Point\n\n\\# no heading\n'));
  it('writes bold, italic and links', () => {
    const letters = [...typed('A ', 50, 100), ...typed('bold ', 60, 100, { bold: true }), ...typed('link', 85, 100), ...typed(' x', 105, 100)];
    expect(markdown(flowOf(story(pageOf(letters, { links: [{ url: 'https://example.com/a b', x: 84, right: 106, y: 90, bottom: 102 }] }))))).toBe('A **bold** [link](<https://example.com/a%20b>) x\n');
  });
});

describe('numbers', () => {
  it.each([
    ['1,250.50', 1250.5, '#,##0.00'], ['1.250,50', 1250.5, '#,##0.00'], ['12,50', 12.5, '0.00'], ['3', 3, 'General'], ['-50.00', -50, '0.00'], ['4.5%', 0.045, '0.0%'], ['(12.25)', -12.25, '0.00;(0.00)'],
    ['RM 45.50', 45.5, '"RM"\\ 0.00'], ['$1,000', 1000, '"$"#,##0'], ['20 €', 20, '0\\ "€"'], ['1 250,5', 1250.5, '#,##0.0'],
  ])('reads %s', (text, value, format) => expect(cellNumber(text)).toEqual({ value, format }));
  it.each(['0042', '12-05-2026', '2.', '1,25,000', '1234567890123456', '+60 12-345 6789', 'A4', '', '(5', '10/12', '1.2.3'])('leaves %s as text', (text) => expect(cellNumber(text)).toBeNull());
});

describe('Excel', () => {
  it('names columns', () => expect([0, 25, 26, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']));
  it('writes numbers as numbers and codes as text', () => {
    const [sheet] = sheetsOf(story(prices), 'table', names);
    expect(sheet!.name).toBe('Table 1');
    const parts = xlsxParts([sheet!]);
    expect(parts['xl/worksheets/sheet1.xml']).toContain('<v>1250.5</v>');
    expect(parts['xl/worksheets/sheet1.xml']).toMatch(/t="inlineStr"><is><t xml:space="preserve">0042</);
  });
  it('puts all tables on one sheet, or each page on its own', () => {
    expect(sheetsOf(story(prices, prices), 'one', names).map((sheet) => [sheet.name, sheet.cells.at(-1)!.row])).toEqual([['Tables', 6]]);
    expect(sheetsOf(story(prices, list), 'page', names).map((sheet) => [sheet.name, sheet.cells[0]!.text])).toEqual([['Page 1', 'Price list'], ['Page 2', '1. First']]);
  });
  it('finds no sheet without a table', () => expect(sheetsOf(story(list), 'table', names)).toEqual([]));
});

describe('Word', () => {
  const body = (pages: PageText[], pageBreaks = true, pictures = new Map<string, string>()) => docxParts(story(...pages), { pageBreaks }, pictures)['word/document.xml']!;
  it('writes headings, lists and tables', () => {
    const xml = body([prices, list]);
    expect(xml).toContain('<w:pStyle w:val="Heading1"/>');
    expect(count(xml, '<w:numPr>')).toBe(3);
    expect([count(xml, '<w:tr>'), count(xml, '<w:tc>')]).toEqual([3, 6]);
    expect(xml).toContain('w:val="single"');
  });
  it('starts a page where the PDF does, or lets the text run on', () => {
    const pages = [pageOf(typed('One.', 50, 100)), pageOf(typed('Two.', 50, 100))];
    expect(count(body(pages), '<w:pageBreakBefore/>')).toBe(1);
    expect(count(body(pages, false), '<w:pageBreakBefore/>')).toBe(0);
  });
  it('starts a section for another page size', () => {
    const xml = body([pageOf(typed('One.', 50, 100)), pageOf(typed('Two.', 50, 100), { width: 842, height: 595 })]);
    expect(xml.match(/<w:pgSz[^>]*>/g)).toEqual(['<w:pgSz w:w="11900" w:h="16840"/>', '<w:pgSz w:w="16840" w:h="11900" w:orient="landscape"/>']);
  });
  it('makes white text dark, because its ground is missing', () => expect(body([pageOf([...typed('Red', 50, 100, { color: '#ff0000' }), ...typed('White', 80, 100, { color: '#ffffff' })])])).toMatch(/^(?!.*ffffff).*ff0000/s));
  it('places a picture that the engine could read, and leaves out another one', () => {
    const page = pageOf(typed('Text', 50, 60), { pictures: [{ x: 50, y: 100, right: 250, bottom: 200, spot: 0 }, { x: 50, y: 300, right: 250, bottom: 400, spot: 1 }] });
    const xml = body([page], true, new Map([['0:0', 'image1.png']]));
    expect(count(xml, '<w:drawing>')).toBe(1);
    expect(xml).toContain('cx="2540000" cy="1270000"');
  });
});

describe('PowerPoint', () => {
  it('makes one slide for each page, with a box for each paragraph', () => {
    const parts = pptxParts(storyOf([prices, list], { withoutEdges: false }), ['page1.png', null]);
    expect(count(parts['ppt/slides/slide1.xml']!, '<p:pic>')).toBe(1);
    expect(count(parts['ppt/slides/slide1.xml']!, 'txBox="1"')).toBe(7);
    expect(count(parts['ppt/slides/slide2.xml']!, '<p:pic>')).toBe(0);
    expect(parts['ppt/presentation.xml']).toContain('<p:sldSz cx="7556500" cy="10693400"/>');
  });
});

describe('what a file lacks', () => {
  const scan = pageOf([], { pictures: [{ x: 0, y: 0, right: 595, bottom: 842, spot: 0 }] });
  const read = { ...scan, letters: typed('Found', 50, 100, { hidden: true }) };
  it('tells about scans', () => {
    expect(missingText([scan, pageOf([])], 'docx')).toEqual({ code: 'no-text', stop: true });
    expect(missingText([scan, list], 'txt')).toEqual({ code: 'some-no-text', stop: false });
    expect(missingText([list, pageOf([])], 'txt')).toBeNull();
    expect(missingText([read], 'md')).toBeNull();
  });
  it('does not write the hidden text of a scan on a slide', () => expect(missingText(usedPages([read], 'pptx'), 'pptx')).toEqual({ code: 'slides-pictures', stop: false }));
});

describe('small parts', () => {
  it.each([['ABCDEF+TimesNewRomanPSMT', 'Times New Roman'], ['Arial-BoldMT', 'Arial'], ['NotoSans-Regular', 'Noto Sans'], ['CMR10', 'Times New Roman'], ['CIDFont+F1', 'Arial'], ['Calibri,Bold', 'Calibri'], ['', 'Arial'], ['Georgia-BoldItalic', 'Georgia']])('finds the family of %s', (font, family) => expect(familyOf(font)).toBe(family));
  it('writes only what XML allows', () => expect(esc('a<b>&"\u0001\ud800c😀')).toBe('a&lt;b&gt;&amp;&quot;c😀'));
  it('knows an empty page and a picture with holes', () => {
    const picture = (value: number) => ({ width: 6, height: 6, data: new Uint8ClampedArray(144).fill(value) });
    expect([isWhite(picture(255)), isWhite(picture(254)), isSolid(picture(255)), isSolid(picture(100))]).toEqual([true, false, true, false]);
  });
});
