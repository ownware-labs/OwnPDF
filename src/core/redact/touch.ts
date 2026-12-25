import { GRAZE } from '../content/rewriter.ts';
import { BOTTOM, TOP } from '../content/textFont.ts';
import { boundsOf, touches } from '../content/areas.ts';
import type { Area, Letter } from '../layout/page.ts';
import type { Point, Quad } from '../matrix.ts';

/** Says which letters belong to an area. The screen, the search and the last check use this one rule. */

/** The box of a letter on the page as it is seen. */
export function letterQuad({ x, right, base, angle, style: { size } }: Letter): Quad {
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
  const at = (along: number, up: number): Point => [x + along * cos - up * sin, base - along * sin - up * cos];
  return [at(0, BOTTOM * size), at(right - x, BOTTOM * size), at(right - x, TOP * size), at(0, TOP * size)];
}
export const letterArea = (letter: Letter): Area => boundsOf(letterQuad(letter));

export const isIn = (letter: Letter, areas: readonly Area[], slack = GRAZE): boolean => {
  const quad = letterQuad(letter);
  return areas.some((area) => touches(quad, area, slack));
};
