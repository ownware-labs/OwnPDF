import type { Area } from '../layout/page.ts';
import type { Point, Quad } from '../matrix.ts';

/** Finds out what lies in an area. An area is level; a letter or a picture can be turned. */

const reach = (points: readonly Point[], x: number, y: number): [number, number] => {
  const all = points.map((point) => point[0] * x + point[1] * y);
  return [Math.min(...all), Math.max(...all)];
};
const cornersOf = ({ x, y, right, bottom }: Area): Quad => [[x, y], [right, y], [right, bottom], [x, bottom]];

/** True when a shape with four corners reaches into the area by more than "slack". Two shapes are apart when a straight line fits between them. */
export function touches(quad: Quad, area: Area, slack = 0): boolean {
  const inner: Area = { x: area.x + slack, y: area.y + slack, right: area.right - slack, bottom: area.bottom - slack };
  if (inner.x >= inner.right || inner.y >= inner.bottom) return false;
  const corners = cornersOf(inner);
  const sides = quad.map((from, i) => {
    const to = quad[(i + 1) % 4]!;
    return [from[1] - to[1], to[0] - from[0]] as const;
  }).filter(([x, y]) => Math.hypot(x, y) > 1e-9);
  return [[1, 0] as const, [0, 1] as const, ...sides].every(([x, y]) => {
    const [[low, high], [least, most]] = [reach(quad, x, y), reach(corners, x, y)];
    return high > least && low < most;
  });
}

export const boundsOf = (points: readonly Point[]): Area => {
  const [[x, right], [y, bottom]] = [reach(points, 1, 0), reach(points, 0, 1)];
  return { x, y, right, bottom };
};
export const holds = (area: Area, inner: Area, slack = 0): boolean => inner.x >= area.x - slack && inner.y >= area.y - slack && inner.right <= area.right + slack && inner.bottom <= area.bottom + slack;
export const overlaps = (a: Area, b: Area): boolean => a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom;

/** What is left of a level box when an area is cut out of it. */
export function without(box: Area, hole: Area): Area[] {
  if (!overlaps(box, hole)) return [box];
  const [top, bottom] = [Math.max(box.y, hole.y), Math.min(box.bottom, hole.bottom)];
  return [{ ...box, bottom: top }, { ...box, y: bottom }, { ...box, y: top, bottom, right: Math.max(box.x, hole.x) }, { ...box, y: top, bottom, x: Math.min(box.right, hole.right) }]
    .filter((part) => part.right - part.x > 1e-6 && part.bottom - part.y > 1e-6);
}
