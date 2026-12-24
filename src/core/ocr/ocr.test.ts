import { describe, expect, it } from 'vitest';
import { block, pageOf, typed } from '../../../tests/typed.ts';
import type { PlacedPicture } from '../layout/page.ts';
import { blankFont } from './blankFont.ts';
import { cleanPaper, hasInk } from './clean.ts';
import { halfGrey, pgmFile, turnGrey, type GreyMap } from './greyMap.ts';
import { layerCommands } from './textLayer.ts';
import { bestTurn, isDoubtful, readScore, turnsToTry } from './turning.ts';
import { joinWide, pagesToRead, sureLines, type ReadLine } from './words.ts';

const picture = (x: number, y: number, right: number, bottom: number): PlacedPicture => ({ x, y, right, bottom, spot: 0 });
const line = (texts: [string, number, number, number?][], base = 100, size = 10): ReadLine =>
  ({ from: [0, base], to: [500, base], size, words: texts.map(([text, x, right, sure = 95]) => ({ text, x, right, height: size * 0.8, sure })) });
const map = (width: number, height: number, shade: (x: number, y: number) => number): GreyMap =>
  ({ width, height, data: Uint8Array.from({ length: width * height }, (_, i) => shade(i % width, Math.floor(i / width))) });

describe('pages to read', () => {
  const full = picture(0, 0, 595, 842);
  const scan = pageOf([], { pictures: [full] });
  const text = pageOf(block(['Some text'], 50, 100));
  const both = pageOf(typed('Some text', 50, 100), { pictures: [picture(50, 200, 350, 500)] });
  const stamped = pageOf(typed('Scanned by office 3', 50, 830), { pictures: [full] });
  const done = pageOf(typed('Read before', 50, 100, { hidden: true }), { pictures: [full] });
  it('takes scans, also with a small printed line, and never reads a page twice', () => {
    expect(pagesToRead([scan, text, both, stamped, done], 'scans')).toEqual([1, 4]);
    expect(pagesToRead([scan, text, both, stamped, done], 'all')).toEqual([1, 3, 4]);
  });
});

describe('read words', () => {
  it('leaves out uncertain words and lone signs', () => {
    const [first] = sureLines([line([['Rent', 0, 40], ['|', 45, 47, 55], ['paid', 50, 80, 12], ['-', 90, 95, 90]])]);
    expect(first!.words.map(({ text }) => text)).toEqual(['Rent', '-']);
    expect(sureLines([line([['~~', 0, 40, 20]])])).toEqual([]);
  });
  it('drops a small line that lies inside large letters', () => {
    const large = line([['房屋租赁合同', 60, 200]], 100, 24);
    expect(sureLines([line([['A=', 140, 190]], 92, 9), large, line([['Next', 60, 90]], 120, 10)]).map(({ words }) => words[0]!.text)).toEqual(['房屋租赁合同', 'Next']);
  });
  it('gives Chinese letters their real size', () => {
    expect(sureLines([{ ...line([['合同', 0, 20]], 100, 26), words: [{ text: '合同', x: 0, right: 20, height: 10, sure: 95 }] }])[0]!.size).toBeCloseTo(11);
  });
  it('joins Chinese words and corrects the round zero of a year', () => {
    expect(joinWide(line([['二', 0, 10], ['O', 10, 20], ['二七', 20, 40], ['年', 40, 50], ['RM', 60, 80], ['50', 85, 95]])).map(({ text }) => text)).toEqual(['二〇二七年', 'RM', '50']);
    expect(joinWide(line([['甲', 0, 10], ['O', 11, 20], ['乙', 21, 30]])).map(({ text }) => text)).toEqual(['甲', 'O', '乙']);
  });
});

describe('text layer', () => {
  it('puts each word on its place with its width, and keeps the space between words', () => {
    const commands = layerCommands([line([['ab', 50, 70], ['c', 80, 85]])], 842, 'F');
    expect(commands).toContain('3 Tr');
    expect(commands).toContain('/F 10 Tf 200 Tz 1 0 0 1 50 742 Tm <006100620020> Tj');
    expect(commands).toContain('/F 10 Tf 100 Tz 1 0 0 1 80 742 Tm <0063> Tj');
    expect(layerCommands([], 842, 'F')).toBe('');
  });
  it('follows a line that leans', () => {
    const leaning: ReadLine = { ...line([['x', 100, 105]]), from: [0, 100], to: [100, 110] };
    expect(layerCommands([leaning], 842, 'F')).toContain('0.995 -0.1 0.1 0.995 100 732 Tm');
  });
  it('has a font with correct check sums', () => {
    const font = blankFont();
    const view = new DataView(font.buffer);
    let sum = 0;
    for (let i = 0; i < font.length; i += 4) sum = (sum + view.getUint32(i)) >>> 0;
    expect(font.length % 4).toBe(0);
    expect(sum).toBe(0xb1b0afba);
  });
});

describe('pictures of pages', () => {
  it('turns clockwise and back', () => {
    const image = map(3, 2, (x, y) => x + y * 3);
    expect(turnGrey(image, 90)).toEqual({ width: 2, height: 3, data: Uint8Array.from([3, 0, 4, 1, 5, 2]) });
    expect(turnGrey(turnGrey(image, 90), 270)).toEqual(image);
    expect(turnGrey(turnGrey(image, 180), 180)).toEqual(image);
  });
  it('makes a half picture and a PGM file', () => {
    expect(halfGrey(map(4, 2, (x) => x * 10))).toEqual({ width: 2, height: 1, data: Uint8Array.from([5, 25]) });
    expect(new TextDecoder().decode(pgmFile(map(2, 1, () => 65)))).toBe('P5\n2 1\n255\nAA');
  });

  // Paper with grain, and black bars as lines of text.
  const grain = (x: number, y: number) => 235 + ((x * 7 + y * 13) % 11);
  const isText = (x: number, y: number) => x > 40 && x < 260 && y % 30 < 10 && (x + Math.floor(y / 30) * 5) % 14 < 8;
  it('sees that an empty page is empty, also with grain and dust', () => {
    expect(hasInk(cleanPaper(map(300, 300, grain)))).toBe(false);
    expect(hasInk(cleanPaper(map(300, 300, (x, y) => (x % 97 === 0 && y % 89 === 0 ? 30 : grain(x, y)))))).toBe(false);
    expect(hasInk(cleanPaper(map(300, 300, (x, y) => (x > 140 && x < 149 && y > 270 && y < 279 ? 40 : grain(x, y)))))).toBe(false);
    expect(hasInk(cleanPaper(map(300, 300, (x, y) => (x > 140 && x < 150 && y > 260 && y < 290 ? 40 : grain(x, y)))))).toBe(true);
  });
  it('removes a shadow and keeps light text on a dark band', () => {
    const shadow = cleanPaper(map(300, 300, (x, y) => (isText(x, y) ? 30 : 240 - x * 0.3)));
    for (const x of [20, 150, 290]) expect(shadow.data[20 * 300 + x]).toBe(255);
    const band = cleanPaper(map(300, 300, (x, y) => (y < 128 ? (isText(x, y) ? 250 : 40) : 250)));
    expect(band.data[65 * 300 + 50]! - band.data[75 * 300 + 50]!).toBeGreaterThan(150);
  });
  it('sees which way the lines run', () => {
    const page = map(300, 300, (x, y) => (isText(x, y) ? 0 : 255));
    expect(turnsToTry(page)[0]).toBe(0);
    expect(turnsToTry(turnGrey(page, 90))[0]).toBe(270);
  });
});

describe('the way up', () => {
  const good = [line([['agreement', 0, 90], ['starts', 95, 140], ['January', 150, 200]])];
  const bad = [line([['uewe|ey', 0, 90, 40], ['saw', 95, 140, 50], ['Jie', 150, 200, 35]])];
  it('knows a good result from a bad one', () => {
    expect([readScore(good), isDoubtful(good)]).toEqual([22, false]);
    expect([readScore(bad), isDoubtful(bad)]).toEqual([0, true]);
  });
  it('turns only for a clearly better result', () => {
    expect(bestTurn(new Map([[0, 10], [180, 60], [90, 5], [270, 0]]))).toBe(180);
    expect(bestTurn(new Map([[0, 50], [180, 60], [90, 5], [270, 0]]))).toBe(0);
    expect(bestTurn(new Map([[270, 0], [90, 0], [0, 0], [180, 0]]))).toBe(0);
  });
});
