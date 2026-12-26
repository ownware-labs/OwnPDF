import type { Area } from '../layout/page.ts';

/** Compares two pictures of pages. Both have the same scale, but one can be larger. Outside its edge a page is white. */

export interface Pixels { width: number; height: number; data: Uint8ClampedArray }

/** Colors move a little when a picture is stored again, or when print colors go through a profile. An eye sees a difference from here on. */
export const VISIBLE = 24;

/** A smaller difference in one color is not a change. */
const LEAST = 12;
/** Pixels are counted in small squares. Squares with less than this many empty ones between them belong together. */
const SQUARE = 4;
const GAP = 3;
const FEWEST = 3;
/** A page with more places than this is different everywhere. */
const MOST = 60;

/** Reads the darkest and lightest value around a pixel. A letter that moved by a part of a pixel stays between them. */
function isNear({ width, height, data }: Pixels, x: number, y: number, channel: number, value: number, least: number): boolean {
  let [low, high] = [255, 0];
  for (let j = y - 1; j <= y + 1; j += 1) {
    for (let i = x - 1; i <= x + 1; i += 1) {
      const other = i >= 0 && j >= 0 && i < width && j < height ? data[(j * width + i) * 4 + channel]! : 255;
      if (other < low) low = other;
      if (other > high) high = other;
    }
  }
  return value >= low - least && value <= high + least;
}

function isSame(a: Pixels, b: Pixels, x: number, y: number, least: number): boolean {
  const at = x < a.width && y < a.height ? (y * a.width + x) * 4 : -1;
  const other = x < b.width && y < b.height ? (y * b.width + x) * 4 : -1;
  for (let channel = 0; channel < 3; channel += 1) {
    const one = at < 0 ? 255 : a.data[at + channel]!;
    const two = other < 0 ? 255 : b.data[other + channel]!;
    if (Math.abs(one - two) > least && !(isNear(b, x, y, channel, one, least) && isNear(a, x, y, channel, two, least))) return false;
  }
  return true;
}

/** Boxes around the squares that belong together, in squares. */
function boxesOf(counts: Uint16Array, cols: number, rows: number): Area[] {
  const out: Area[] = [];
  const open = new Set([...counts.keys()].filter((at) => counts[at]! > 0));
  for (const start of open) {
    open.delete(start);
    const box = { x: start % cols, y: Math.floor(start / cols), right: start % cols, bottom: Math.floor(start / cols) };
    let sum = 0;
    for (const waiting = [start]; waiting.length;) {
      const at = waiting.pop()!;
      const [x, y] = [at % cols, Math.floor(at / cols)];
      sum += counts[at]!;
      [box.x, box.y, box.right, box.bottom] = [Math.min(box.x, x), Math.min(box.y, y), Math.max(box.right, x), Math.max(box.bottom, y)];
      for (let j = Math.max(0, y - GAP); j <= Math.min(rows - 1, y + GAP); j += 1) {
        for (let i = Math.max(0, x - GAP); i <= Math.min(cols - 1, x + GAP); i += 1) if (open.delete(j * cols + i)) waiting.push(j * cols + i);
      }
    }
    if (sum >= FEWEST) out.push(box);
  }
  return out;
}

const touch = (a: Area, b: Area): boolean => a.x <= b.right && b.x <= a.right && a.y <= b.bottom && b.y <= a.bottom;
const both = (a: Area, b: Area): Area => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) });

function merged(boxes: Area[]): Area[] {
  const out: Area[] = [];
  for (let box of boxes) {
    for (let at = out.findIndex((other) => touch(box, other)); at >= 0; at = out.findIndex((other) => touch(box, other))) box = both(box, out.splice(at, 1)[0]!);
    out.push(box);
  }
  return out;
}

/** The places that look different, in points. "scale" is the number of pixels for one point. A color can differ by "least" steps of 255. */
export function differentAreas(a: Pixels, b: Pixels, scale: number, least = LEAST): Area[] {
  const [width, height] = [Math.max(a.width, b.width), Math.max(a.height, b.height)];
  const [cols, rows] = [Math.ceil(width / SQUARE), Math.ceil(height / SQUARE)];
  const counts = new Uint16Array(cols * rows);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (!isSame(a, b, x, y, least)) counts[Math.floor(y / SQUARE) * cols + Math.floor(x / SQUARE)]! += 1;
  const boxes = merged(boxesOf(counts, cols, rows));
  const few = boxes.length > MOST ? [boxes.reduce(both)] : boxes;
  const side = SQUARE / scale;
  return few.map((box) => ({ x: box.x * side, y: box.y * side, right: (box.right + 1) * side, bottom: (box.bottom + 1) * side })).sort((one, two) => one.y - two.y || one.x - two.x);
}

/** The part of an area that lies on the page. */
export function onPage(areas: Area[], { width, height }: { width: number; height: number }): Area[] {
  return areas.flatMap((area) => (area.x < width && area.y < height ? [{ ...area, right: Math.min(area.right, width), bottom: Math.min(area.bottom, height) }] : []));
}
