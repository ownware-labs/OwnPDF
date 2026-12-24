import { MM_PER_POINT } from './scale.ts';
import type { Box, PageFacts } from './geometry.ts';

/** The part of a page to keep. A box holds shares of the page, so one box fits pages of any size. */

export interface CropOptions { page: number; all: boolean; box: Box | null; own: Record<number, Box> }
export interface Margins { left: number; top: number; right: number; bottom: number }
export type Edge = 'l' | 'r' | 't' | 'b';

const LEAST = 0.02;
export const WHOLE: Box = { x: 0, y: 0, width: 1, height: 1 };
const limit = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), high);
export const isWhole = (box: Box): boolean => box.width > 0.9995 && box.height > 0.9995;

export const boxFor = ({ all, box, own }: CropOptions, page: number): Box | null => (all ? box : (own[page] ?? null));

export function withBox(options: CropOptions, box: Box | null): Partial<CropOptions> {
  if (options.all) return { box };
  const own = { ...options.own };
  if (box) own[options.page] = box;
  else delete own[options.page];
  return { own };
}

export function boxBetween(x1: number, y1: number, x2: number, y2: number): Box | null {
  const [left, right, top, bottom] = [limit(Math.min(x1, x2), 0, 1), limit(Math.max(x1, x2), 0, 1), limit(Math.min(y1, y2), 0, 1), limit(Math.max(y1, y2), 0, 1)];
  return right - left < LEAST || bottom - top < LEAST ? null : { x: left, y: top, width: right - left, height: bottom - top };
}

export const slide = (box: Box, dx: number, dy: number): Box => ({ ...box, x: limit(box.x + dx, 0, 1 - box.width), y: limit(box.y + dy, 0, 1 - box.height) });

/** Moves one edge or one corner. */
export function pull(box: Box, edges: string, dx: number, dy: number): Box {
  let [left, top, right, bottom] = [box.x, box.y, box.x + box.width, box.y + box.height];
  if (edges.includes('l')) left = limit(left + dx, 0, right - LEAST);
  if (edges.includes('r')) right = limit(right + dx, left + LEAST, 1);
  if (edges.includes('t')) top = limit(top + dy, 0, bottom - LEAST);
  if (edges.includes('b')) bottom = limit(bottom + dy, top + LEAST, 1);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

const round = (value: number): number => Math.round(value * 10) / 10;

/** How much goes away on each side, in millimetres. */
export function marginsOf(box: Box | null, page: PageFacts): Margins {
  const { x, y, width, height } = box ?? WHOLE;
  const [w, h] = [page.width * MM_PER_POINT, page.height * MM_PER_POINT];
  return { left: round(x * w), top: round(y * h), right: round((1 - x - width) * w), bottom: round((1 - y - height) * h) };
}

export function boxFromMargins({ left, top, right, bottom }: Margins, page: PageFacts): Box | null {
  const [w, h] = [page.width * MM_PER_POINT, page.height * MM_PER_POINT];
  const x = limit(left / w, 0, 1 - LEAST);
  const y = limit(top / h, 0, 1 - LEAST);
  const box = { x, y, width: limit(1 - x - right / w, LEAST, 1 - x), height: limit(1 - y - bottom / h, LEAST, 1 - y) };
  return isWhole(box) ? null : box;
}
