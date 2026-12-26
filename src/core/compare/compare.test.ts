import { describe, expect, it } from 'vitest';
import type { Letter, PageText, Rule } from '../layout/page.ts';
import { compareWords, type Change } from './comparison.ts';
import { diff } from './diff.ts';
import { differentAreas, type Pixels } from './look.ts';
import { nextChange } from './options.ts';
import { pairPages } from './pairs.ts';

const style = { size: 10, font: 'Helvetica', bold: false, italic: false, color: '#000000', hidden: false };
/** Every letter is 5 points wide. Chinese letters are 10. */
function line(text: string, x: number, base: number, angle = 0): Letter[] {
  let at = 0;
  return Array.from(text).map((letter) => {
    const width = letter > '\u2e80' ? 10 : 5;
    const turn = (angle * Math.PI) / 180;
    const out = { text: letter, x: x + at * Math.cos(turn), right: x + at * Math.cos(turn) + width, base: base - at * Math.sin(turn), angle, style };
    at += width;
    return out;
  });
}
const page = (letters: Letter[][], rules: Rule[] = []): PageText => ({ width: 595, height: 842, letters: letters.flat(), rules, links: [], pictures: [] });
/** One page for each list of lines. */
const file = (...pages: string[][]): PageText[] => pages.map((lines) => page(lines.map((text, i) => line(text, 60, 200 + i * 14))));
const short = (changes: Change[]) => changes.map(({ kind, old, new: now }) => [kind, old.text, now.text]);

describe('diff', () => {
  const rebuilt = (x: number[], y: number[]) => {
    const out: number[] = [];
    let a = 0;
    for (const edit of diff(x, y)) {
      out.push(...x.slice(a, edit.a), ...y.slice(edit.b, edit.bEnd));
      a = edit.aEnd;
    }
    return [...out, ...x.slice(a)];
  };
  it('finds the smallest change', () => {
    expect(diff([1, 2, 3, 4], [1, 2, 9, 4])).toEqual([{ a: 2, aEnd: 3, b: 2, bEnd: 3 }]);
    expect(diff([1, 2, 3], [1, 2, 3])).toEqual([]);
    expect(diff([], [5])).toEqual([{ a: 0, aEnd: 0, b: 0, bEnd: 1 }]);
    expect(diff([1, 2, 3, 4, 5], [2, 3, 7, 5, 8])).toEqual([{ a: 0, aEnd: 1, b: 0, bEnd: 0 }, { a: 3, aEnd: 4, b: 2, bEnd: 3 }, { a: 5, aEnd: 5, b: 4, bEnd: 5 }]);
  });
  it('always leads from the old list to the new one', () => {
    let seed = 7;
    const next = (count: number) => (seed = (seed * 48271) % 2147483647) % count;
    for (let round = 0; round < 60; round += 1) {
      const x = Array.from({ length: next(60) }, () => next(8));
      const y = x.flatMap((value) => (next(5) ? [value] : next(2) ? [next(8)] : [value, next(8), next(8)]));
      expect(rebuilt(x, y)).toEqual(y);
    }
  });
  it('is quick and exact for a long text with a few changes', () => {
    let seed = 3;
    const next = (count: number) => (seed = (seed * 48271) % 2147483647) % count;
    const x = Array.from({ length: 90_000 }, () => next(3000));
    const y = [...x.slice(0, 20_000), ...x.slice(20_500, 60_000), 9001, 9002, ...x.slice(60_000)];
    y[80_000] = 9003;
    const edits = diff(x, y);
    expect(edits).toHaveLength(3);
    expect(rebuilt(x, y)).toEqual(y);
  });
  it('does not stop at two texts with nothing in common', () => {
    const count = 50_000;
    expect(diff(Array.from({ length: count }, (_, i) => i), Array.from({ length: count }, (_, i) => i + count))).toEqual([{ a: 0, aEnd: count, b: 0, bEnd: count }]);
  });
});

describe('page pairs', () => {
  const shares = (...list: [number, number, number][]) => {
    const out = new Map<number, Map<number, number>>();
    for (const [a, b, count] of list) (out.get(a) ?? out.set(a, new Map()).get(a)!).set(b, count);
    return out;
  };
  it('leaves a place free for a new page', () => {
    expect(pairPages(3, 4, shares([1, 1, 90], [2, 3, 80], [3, 4, 70]))).toEqual([{ old: 1, new: 1 }, { old: null, new: 2 }, { old: 2, new: 3 }, { old: 3, new: 4 }]);
  });
  it('follows the larger part of a text that moved over the edge of a page', () => {
    expect(pairPages(2, 2, shares([1, 1, 200], [1, 2, 40], [2, 2, 180]))).toEqual([{ old: 1, new: 1 }, { old: 2, new: 2 }]);
  });
  it('puts pages without equal words in order', () => {
    expect(pairPages(2, 3, new Map())).toEqual([{ old: 1, new: 1 }, { old: 2, new: 2 }, { old: null, new: 3 }]);
  });
});

describe('words', () => {
  it('names changed, removed and added words with their places', () => {
    const { changes } = compareWords(file(['The buyer pays 100 ringgit on Monday', 'and signs the old paper here']), file(['The buyer pays 250 ringgit on Monday', 'and signs the paper here today']));
    expect(short(changes)).toEqual([['changed', '100', '250'], ['removed', 'old', ''], ['added', '', 'today']]);
    expect(changes[0]!.old.spots).toEqual([{ page: 1, areas: [{ x: 135, y: 192, right: 150, bottom: 202 }] }]);
    // The place for the removed word is before the next word, so it has no width.
    const [place] = changes[1]!.new.spots[0]!.areas;
    expect(place!.right - place!.x).toBe(0);
    expect(changes[1]!.new.spots[0]!.page).toBe(1);
  });
  it('does not see a change when only the lines and pages break at other places', () => {
    const old = file(['one two three four five', 'six seven eight nine ten'], ['eleven twelve']);
    const now = file(['one two three', 'four five six seven', 'eight nine'], ['ten eleven twelve']);
    expect(compareWords(old, now).changes).toEqual([]);
  });
  it('puts a word together that the end of a line divides', () => {
    expect(compareWords(file(['a long agree-', 'ment and a well-', 'known name']), file(['a long agreement and', 'a well-known name'])).changes).toEqual([]);
  });
  it('joins changes that have only a small word between them', () => {
    const { changes } = compareWords(file(['Payment is due after thirty working days of delivery']), file(['Payment is due before sixty calendar weeks of delivery']));
    expect(short(changes)).toEqual([['changed', 'after thirty working days', 'before sixty calendar weeks']]);
    const small = compareWords(file(['The meeting on 10 June 2026 is in Ipoh']), file(['The meeting on 12 June 2027 is in Ipoh']));
    expect(short(small.changes)).toEqual([['changed', '10', '12'], ['changed', '2026', '2027']]);
  });
  it('marks a new paragraph from its own first word', () => {
    const { changes } = compareWords(file(['The buyer pays now', 'The buyer signs now']), file(['The buyer pays now', 'The seller sends all goods', 'The buyer signs now']));
    expect(short(changes)).toEqual([['added', '', 'The seller sends all goods']]);
  });
  it('marks a new sentence from its start, or a new paragraph with another number', () => {
    const sentence = compareWords(file(['Pay now. The buyer signs here.']), file(['Pay now. The seller sends it. The buyer signs here.']));
    expect(short(sentence.changes)).toEqual([['added', '', 'The seller sends it.']]);
    const clause = compareWords(file(['4. The buyer checks all']), file(['4. The buyer names one person.', '5. The buyer checks all']));
    expect(short(clause.changes)).toEqual([['added', '', 'The buyer names one person. 5.']]);
  });
  it('compares Chinese text letter by letter', () => {
    const { changes } = compareWords(file(['买方应在三十天内付款给卖方']), file(['买方应在六十天内付款给卖方']));
    expect(short(changes)).toEqual([['changed', '三', '六']]);
  });
  it('reads turned text at its real place', () => {
    const [old, now] = ['SIDE NOTE ONE', 'SIDE NOTE TWO'].map((text) => [page([line('body text', 60, 200), line(text, 40, 700, 90)])]);
    const { changes } = compareWords(old!, now!);
    expect(short(changes)).toEqual([['changed', 'ONE', 'TWO']]);
    const area = changes[0]!.new.spots[0]!.areas[0]!;
    expect([area.x, area.y, area.right, area.bottom].map(Math.round)).toEqual([32, 635, 42, 650]);
  });

  const book = (count: number, title: string, texts = Array.from({ length: count }, (_, i) => `words of part ${String.fromCharCode(65 + i)} only`)) =>
    texts.map((text, i) => page([line(title, 60, 40), line(text, 60, 200), line(`more of ${text}`, 60, 214), line(`Page ${i + 1} of ${texts.length}`, 60, 810)]));
  it('does not report page numbers that move with their pages', () => {
    const old = book(4, 'Manual');
    const texts = ['words of part A only', 'a page that is really new', 'words of part B only', 'words of part C only', 'words of part D only'];
    const { changes, pairs } = compareWords(old, book(5, 'Manual', texts));
    expect(short(changes)).toEqual([['added', '', 'a page that is really new more of a page that is really new']]);
    expect(pairs[1]).toEqual({ old: null, new: 2 });
  });
  it('reports a new title once, with all its pages', () => {
    const { changes } = compareWords(book(4, 'Manual draft'), book(4, 'Manual final'));
    expect(short(changes)).toEqual([['changed', 'draft', 'final']]);
    expect(changes[0]!.new.spots.map((spot) => spot.page)).toEqual([1, 2, 3, 4]);
  });
  it('finds the title of a file with one page in the longer file', () => {
    const { changes } = compareWords(book(1, 'Manual'), book(3, 'Manual'));
    expect(changes.map((change) => change.kind)).toEqual(['added']);
    expect(changes[0]!.new.text).not.toContain('Manual');
  });
  it('names pages without text, and shows such a page when only one file has it', () => {
    const old = file(['the same words']);
    const { changes, empty } = compareWords(old, [...old, page([])]);
    expect(empty).toEqual({ old: [], new: [2] });
    expect(changes).toMatchObject([{ kind: 'added', new: { text: '', spots: [{ page: 2, areas: [{ x: 0, y: 0, right: 595, bottom: 842 }] }] } }]);
  });
  it('keeps a new page apart from a change beside it', () => {
    const old = file(['one two three four', 'part five has seven words'], ['old page start and more of it']);
    const now = file(['one two three four', 'part five has seven words'], ['all of this is new'], ['new page start and more of it']);
    const { changes } = compareWords(old, now);
    expect(short(changes)).toEqual([['added', '', 'all of this is new'], ['changed', 'old', 'new']]);
    expect(changes[0]!.old.spots).toEqual([]);
  });
  it('compares cells of a table one by one', () => {
    const lines = [150, 180, 210].flatMap((y) => [{ x: 50, y, right: 350, bottom: y }]).concat([50, 200, 350].map((x) => ({ x, y: 150, right: x, bottom: 210 })));
    const table = (cell: string[]) => [page([line('Name', 60, 168), line('Price', 210, 168), ...cell.map((text, i) => line(text, 60, 190 + i * 12)), line('RM 20', 210, 190)], lines)];
    expect(compareWords(table(['Blue pen']), table(['Blue', 'pen'])).changes).toEqual([]);
  });
});

describe('looks', () => {
  const sheet = (draw: (x: number, y: number) => number | null, width = 200, height = 120): Pixels => {
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.fill(draw(x, y) ?? 255, (y * width + x) * 4, (y * width + x) * 4 + 3);
    return { width, height, data };
  };
  const box = (left: number, top: number, side: number, value = 0) => (x: number, y: number) => (x >= left && x < left + side && y >= top && y < top + side ? value : null);
  it('finds nothing in equal pictures', () => expect(differentAreas(sheet(box(20, 20, 30)), sheet(box(20, 20, 30)), 1)).toEqual([]));
  it('finds one place for each thing that moved or is new', () => {
    const [one, two] = [box(20, 20, 10), box(150, 80, 12)];
    const areas = differentAreas(sheet(one), sheet((x, y) => one(x, y) ?? two(x, y)), 2);
    expect(areas).toEqual([{ x: 74, y: 40, right: 82, bottom: 46 }]);
  });
  it('sees a light color, but not a soft edge that moved a little', () => {
    expect(differentAreas(sheet(() => null), sheet(box(40, 40, 20, 238)), 1)).toHaveLength(1);
    const edge = (soft: number) => sheet((x, y) => (y > 90 || x < 50 || x > 80 ? null : x === 50 ? soft : 0));
    expect(differentAreas(edge(200), edge(90), 1)).toEqual([]);
  });
  it('shows the part that only a larger page has', () => {
    expect(differentAreas(sheet(() => null, 100, 100), sheet(box(150, 20, 8), 200, 120), 1)).toHaveLength(1);
  });
});

describe('the chosen change', () => {
  it('moves on, and the first one follows the last one', () => {
    const list = [{ id: 4 }, { id: 7 }, { id: 9 }];
    expect([nextChange(list, null, 1), nextChange(list, null, -1), nextChange(list, 4, 1), nextChange(list, 9, 1), nextChange(list, 4, -1), nextChange([], null, 1)]).toEqual([4, 9, 7, 4, 9, null]);
  });
});
