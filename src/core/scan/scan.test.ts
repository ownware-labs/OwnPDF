import { describe, expect, it } from 'vitest';
import { findPaper, type Corners } from './edges.ts';
import { applyLook, toBits } from './looks.ts';
import { perspective, straighten, type Picture } from './straighten.ts';

type Color = [number, number, number];

function draw(width: number, height: number, color: (x: number, y: number) => Color): Picture {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set([...color(x, y), 255], (y * width + x) * 4);
  return { width, height, data };
}
const at = ({ width, data }: Picture, x: number, y: number): number[] => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3)];

const TABLE: Color = [70, 55, 45];
const SHEET: Corners = [{ x: 120, y: 60 }, { x: 480, y: 90 }, { x: 520, y: 620 }, { x: 80, y: 580 }];
const isInside = (corners: Corners, x: number, y: number): boolean => corners.every((a, i) => {
  const b = corners[(i + 1) % 4]!;
  return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0;
});
/** A sheet on a dark table, with lines of text and a shadow from left to right. */
const photo = draw(600, 700, (x, y) => {
  if (!isInside(SHEET, x, y)) return TABLE;
  const light = 1 - (x / 600) * 0.4;
  const ink = y % 40 < 8 && x > 180 && x < 420 && y > 150 && y < 500 && x % 12 < 7;
  return (ink ? [40, 40, 40] : [250, 235, 205]).map((value) => value * light) as Color;
});

describe('findPaper', () => {
  it('finds the corners of a sheet that was photographed from the side', () => {
    const found = findPaper(photo)!;
    found.forEach((corner, i) => {
      expect(Math.abs(corner.x - SHEET[i]!.x)).toBeLessThan(8);
      expect(Math.abs(corner.y - SHEET[i]!.y)).toBeLessThan(8);
    });
  });
  it('leaves a photo whole when there is no clear sheet', () => {
    expect(findPaper(draw(400, 500, () => [240, 240, 240])), 'only paper').toBeNull();
    expect(findPaper(draw(400, 500, (x, y) => (Math.hypot(x - 200, y - 250) < 150 ? [240, 240, 240] : TABLE))), 'a plate').toBeNull();
    expect(findPaper(draw(400, 500, (x) => (x > 185 && x < 215 ? [240, 240, 240] : TABLE))), 'a strip').toBeNull();
  });
  it('keeps the dark half of a page', () => {
    expect(findPaper(draw(400, 500, (x) => (x < 200 ? TABLE : [240, 240, 240])))).toBeNull();
    expect(findPaper(draw(400, 500, (x, y) => (x < 200 || y < 200 ? TABLE : [240, 240, 240])))).toBeNull();
  });
  it('finds a sheet that leaves the photo at one side', () => expect(findPaper(draw(400, 500, (x, y) => (x < 40 || x > 350 || y < 50 ? TABLE : [240, 240, 240])))).not.toBeNull());
  it('does not cut a page in two at a dark band', () => {
    expect(findPaper(draw(400, 500, (x, y) => (x < 40 || x > 360 || y < 40 || y > 460 || (y > 180 && y < 240) ? TABLE : [240, 240, 240])))).toBeNull();
  });
});

describe('straighten', () => {
  it('leads each corner of the page to a corner of the sheet', () => {
    const place = perspective(SHEET);
    ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).forEach(([u, v], i) => {
      const [x, y] = place(u, v);
      expect(x).toBeCloseTo(SHEET[i]!.x);
      expect(y).toBeCloseTo(SHEET[i]!.y);
    });
  });
  it('gives a page without any table on it', () => {
    const page = straighten(photo, findPaper(photo)!);
    expect(page.height / page.width).toBeGreaterThan(1.1);
    for (const [x, y] of [[3, 3], [page.width - 4, 3], [page.width - 4, page.height - 4], [3, page.height - 4]] as const) expect(at(page, x, y)[0]).toBeGreaterThan(120);
  });
});

describe('applyLook', () => {
  const page = () => straighten(photo, SHEET);
  const inks = (picture: Picture): number => {
    let count = 0;
    for (let i = 0; i < picture.data.length; i += 4) if (picture.data[i]! < 100) count += 1;
    return count;
  };
  it('makes the paper white, also in the shadow, and keeps the ink dark', () => {
    const clean = applyLook(page(), 'colour');
    for (const x of [10, 200, clean.width - 10]) expect(at(clean, x, 20)).toEqual([255, 255, 255]);
    expect(inks(clean)).toBeGreaterThan(5000);
  });
  it('keeps the colors of a large box and of a marker', () => {
    const colored = () => draw(640, 640, (x, y) => (y > 300 && y < 520 && x > 100 && x < 540 ? [150, 205, 160] : y > 100 && y < 130 ? [250, 240, 90] : [235, 235, 230]));
    const clean = applyLook(colored(), 'colour');
    const box = at(clean, 320, 410);
    expect(box[1]! - box[0]!).toBeGreaterThan(40);
    expect(at(clean, 320, 115)[2]).toBeLessThan(130);
    expect(at(clean, 20, 600)).toEqual([255, 255, 255]);
    expect(new Set(at(applyLook(colored(), 'grey'), 320, 410)).size).toBe(1);
  });
  it('uses only black and white', () => {
    const { data } = applyLook(page(), 'black');
    expect(new Set(data.filter((_, i) => i % 4 !== 3))).toEqual(new Set([0, 255]));
  });
  it('leaves a photo as it is', () => expect(at(applyLook(page(), 'photo'), 10, 20)).toEqual(at(page(), 10, 20)));
  it('packs eight pixels into a byte and starts each row with a new byte', () => {
    expect([...toBits(draw(10, 2, (x, y) => ((x + y) % 2 ? [0, 0, 0] : [255, 255, 255])))]).toEqual([0b1010_1010, 0b1000_0000, 0b0101_0101, 0b0100_0000]);
  });
});
