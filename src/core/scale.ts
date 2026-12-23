import type { PageFacts } from './types.ts';

export const MM_PER_POINT = 25.4 / 72;
const STEPS = [5, 10, 20, 50, 100, 200, 500];

export interface MatScale {
  /** Size of one mat square on the screen, in pixels. */
  squarePx: number;
  /** What one square stands for, in centimetres. */
  squareCm: number;
  /** Screen pixels for one PDF point. */
  pxPerPoint: number;
}

/** All pages share one scale. A very large page makes each square stand for more centimetres. */
export function matScale(pages: PageFacts[], squarePx: number, maxPx: number): MatScale {
  const longest = pages.reduce((most, page) => Math.max(most, page.width, page.height), 1) * MM_PER_POINT;
  const squareCm = STEPS.find((cm) => (longest * squarePx) / (cm * 10) <= maxPx) ?? STEPS[STEPS.length - 1]!;
  return { squarePx, squareCm, pxPerPoint: (squarePx * MM_PER_POINT) / (squareCm * 10) };
}
