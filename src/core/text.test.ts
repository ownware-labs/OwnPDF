import { describe, expect, it } from 'vitest';
import { canPrint, guardOf } from './access.ts';
import { jpegOrientation } from './exif.ts';
import { sniffFormat } from './fileKinds.ts';
import { baseName, safeName, uniqueNames, withExtension } from './fileNames.ts';
import { formatBytes, paperName } from './format.ts';
import { A4, placeImage } from './imageLayout.ts';
import { formatPages, parseRanges, rangesToPages } from './ranges.ts';
import { matScale } from './scale.ts';
import { matches } from './search.ts';
import { splitBySize } from './sizeSplit.ts';

const bytes = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));

describe('page ranges', () => {
  it('reads single pages, ranges, open ends and reverse order', () => {
    expect(rangesToPages(parseRanges('1, 3-5, 9-', 10))).toEqual([1, 3, 4, 5, 9, 10]);
    expect(rangesToPages(parseRanges('4-2', 5))).toEqual([4, 3, 2]);
  });
  it('reads signs from a Chinese keyboard', () => {
    expect(rangesToPages(parseRanges('１，３－４、6', 6))).toEqual([1, 3, 4, 6]);
  });
  it.each([['', 'pick-pages'], ['a', 'bad-range'], ['1--2', 'bad-range'], ['0', 'range-outside'], ['3-12', 'range-outside']])('refuses "%s"', (text, code) => {
    expect(() => parseRanges(text, 10)).toThrow(expect.objectContaining({ code }));
  });
  it('writes short text', () => expect(formatPages([1, 2, 3, 7, 6])).toBe('1-3, 7, 6'));
});

describe('file names', () => {
  it('makes names that every system accepts', () => {
    expect(safeName('a/b:c*?.')).toBe('a b c');
    expect(safeName('  ')).toBe('document');
    expect(safeName('CON')).toBe('CON file');
    expect(safeName('合同 2026')).toBe('合同 2026');
  });
  it('adds the extension once', () => {
    expect(withExtension('Report.PDF', 'pdf')).toBe('Report.pdf');
    expect(baseName('Q3 v1.2.pdf')).toBe('Q3 v1.2');
  });
  it('numbers repeated names without case', () => expect(uniqueNames(['a.pdf', 'A.pdf', 'a.pdf'])).toEqual(['a.pdf', 'A (2).pdf', 'a (3).pdf']));
});

describe('file type', () => {
  it('reads the bytes, not the name', () => {
    expect(sniffFormat(bytes('%PDF-1.7'))).toBe('pdf');
    expect(sniffFormat(bytes(`${' '.repeat(500)}%PDF-1.4`))).toBe('pdf');
    expect(sniffFormat(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0))).toBe('jpg');
    expect(sniffFormat(bytes('RIFF1234WEBPVP8 '))).toBe('webp');
    expect(sniffFormat(bytes('hello world'))).toBeNull();
    expect(sniffFormat(new Uint8Array())).toBeNull();
  });
});

describe('access to restricted files', () => {
  const noPrint = 0xffff_ffff & ~0b100;
  const file = { encrypted: true, ownerUnlocked: false, permissions: noPrint };
  it('sees a restriction until the owner password is used', () => {
    expect(guardOf(file)).toBe('restricted');
    expect(guardOf({ ...file, ownerUnlocked: true })).toBe('password');
    expect(guardOf({ ...file, permissions: 0xffff_fffc })).toBe('password');
    expect(guardOf({ encrypted: false, ownerUnlocked: false, permissions: 0xffff_ffff })).toBe('none');
  });
  it('knows when the owner blocks printing', () => {
    expect(canPrint(file)).toBe(false);
    expect(canPrint({ ...file, ownerUnlocked: true })).toBe(true);
  });
});

describe('split by size', () => {
  const run = (sizes: number[], limit: number) => {
    const steps = splitBySize(sizes.length, limit);
    let probes = 0;
    let next = steps.next();
    while (!next.done) {
      probes += 1;
      next = steps.next(sizes.slice(next.value.from - 1, next.value.to).reduce((a, b) => a + b, 0));
    }
    return { ranges: next.value.map((r) => [r.from, r.to]), probes };
  };
  it('fills each part up to the limit', () => {
    expect(run([4, 4, 4, 4, 4], 9).ranges).toEqual([[1, 2], [3, 4], [5, 5]]);
    expect(run([1, 1, 1], 9).ranges).toEqual([[1, 3]]);
  });
  it('keeps a page that is over the limit on its own', () => expect(run([2, 50, 2, 2], 5).ranges).toEqual([[1, 1], [2, 2], [3, 4]]));
  it('needs few measurements for a long file', () => {
    const { ranges, probes } = run(Array.from({ length: 300 }, () => 10), 500);
    expect(ranges).toHaveLength(6);
    expect(probes).toBeLessThan(60);
  });
});

describe('images', () => {
  it('fits a page around the image and never goes over A4', () => {
    expect(placeImage({ width: 400, height: 200 }, { size: 'fit', orientation: 'auto', margin: 'none' }).page).toEqual({ width: 300, height: 150 });
    const big = placeImage({ width: 6000, height: 4000 }, { size: 'fit', orientation: 'auto', margin: 'none' }).page;
    expect(big.width).toBeCloseTo(A4.height, 1);
  });
  it('turns the paper to suit the image and centres it', () => {
    const placed = placeImage({ width: 2000, height: 1000 }, { size: 'a4', orientation: 'auto', margin: 'small' });
    expect(placed.page.width).toBeGreaterThan(placed.page.height);
    expect(placed.x * 2 + placed.width).toBeCloseTo(placed.page.width, 5);
    expect(placed.y * 2 + placed.height).toBeCloseTo(placed.page.height, 5);
  });
  it('reads the EXIF turn in both byte orders and survives bad data', () => {
    const jpeg = (tiff: number[]) => Uint8Array.of(0xff, 0xd8, 0xff, 0xe1, 0, 8 + tiff.length, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xff, 0xda, 0, 0);
    expect(jpegOrientation(jpeg([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0]))).toBe(6);
    expect(jpegOrientation(jpeg([0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, 8, 0, 0, 0]))).toBe(8);
    expect(jpegOrientation(jpeg([0x4d, 0x4d, 0, 42, 0, 0, 0xff, 0xff]))).toBe(1);
    expect(jpegOrientation(Uint8Array.of(1, 2, 3))).toBe(1);
  });
});

describe('screen helpers', () => {
  it('uses one scale and makes squares stand for more on very large pages', () => {
    expect(matScale([{ width: 595, height: 842 }], 30, 200).squareCm).toBe(5);
    expect(matScale([{ width: 595, height: 842 }, { width: 2384, height: 3370 }], 30, 200).squareCm).toBe(20);
  });
  it('names sizes', () => {
    expect(formatBytes(999)).toBe('999 B');
    expect(formatBytes(1_540_000)).toBe('1.5 MB');
    expect(formatBytes(999_900)).toBe('1 MB');
    expect(paperName(842, 595)).toBe('A4');
    expect(paperName(226.8, 467.7)).toBe('80 x 165 mm');
  });
  it('finds a tool by any word, without accents', () => {
    expect(matches('split pdf', 'Split', 'cut pdf apart')).toBe(true);
    expect(matches('合并', '合并 PDF')).toBe(true);
    expect(matches('xyz', 'Split')).toBe(false);
  });
});
