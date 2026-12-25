import type { Area } from '../layout/page.ts';
import { inverse, move, type Matrix, type Point } from '../matrix.ts';
import { boundsOf, holds, overlaps, without } from './areas.ts';
import { numbers } from './write.ts';

/** Cuts areas out of lines and boxes. Only level and upright shapes can be cut, because then no trace of the old shape is left. */

/** One line of a shape without a break. "raw" holds the commands that drew it. The points are places on the page. */
export interface Stroke { points: Point[]; closed: boolean; curved: boolean; raw: string }

const NEARLY = 0.01;
const isLevel = ([x1, y1]: Point, [x2, y2]: Point): boolean => Math.abs(x1 - x2) < NEARLY || Math.abs(y1 - y2) < NEARLY;
const same = (a: Point, b: Point): boolean => Math.abs(a[0] - b[0]) < NEARLY && Math.abs(a[1] - b[1]) < NEARLY;

/** The box that a line goes around. Null: it is no box. */
function boxOf({ points, curved }: Stroke): Area | null {
  const corners = points.length === 5 && same(points[0]!, points[4]!) ? points.slice(0, 4) : points;
  if (curved || corners.length !== 4 || !corners.every((corner, i) => isLevel(corner, corners[(i + 1) % 4]!))) return null;
  const box = boundsOf(corners);
  return corners.every(([x, y]) => (Math.abs(x - box.x) < NEARLY || Math.abs(x - box.right) < NEARLY) && (Math.abs(y - box.y) < NEARLY || Math.abs(y - box.bottom) < NEARLY)) ? box : null;
}

/** Which way around the line goes. Two boxes in opposite directions make a frame. */
const turnsLeft = (points: Point[]): boolean => points.reduce((sum, [x, y], i) => {
  const [nx, ny] = points[(i + 1) % points.length]!;
  return sum + x * ny - nx * y;
}, 0) > 0;

function linesOf({ points, closed, curved }: Stroke, close: boolean): [Point, Point][] | null {
  const ends = points.slice(1).map((point, i) => [points[i]!, point] as [Point, Point]);
  if ((closed || close) && points.length > 2 && !same(points[0]!, points.at(-1)!)) ends.push([points.at(-1)!, points[0]!]);
  return curved || !ends.every(([from, to]) => isLevel(from, to)) ? null : ends;
}

function cutLine([from, to]: [Point, Point], holes: Area[]): [Point, Point][] {
  const flat = Math.abs(from[1] - to[1]) < NEARLY;
  const [along, across] = flat ? [0, 1] as const : [1, 0] as const;
  let parts: [number, number][] = [[Math.min(from[along], to[along]), Math.max(from[along], to[along])]];
  for (const hole of holes) {
    const [low, high, near, far] = flat ? [hole.y, hole.bottom, hole.x, hole.right] : [hole.x, hole.right, hole.y, hole.bottom];
    if (from[across] <= low || from[across] >= high) continue;
    parts = parts.flatMap(([start, end]) => [[start, Math.min(end, near)], [Math.max(start, far), end]] as [number, number][]).filter(([start, end]) => end - start > 1e-6);
  }
  return parts.map(([start, end]) => (flat ? [[start, from[1]], [end, from[1]]] : [[from[0], start], [from[0], end]]) as [Point, Point]);
}

const FILLS: Record<string, string> = { f: 'f', F: 'f', 'f*': 'f*', B: 'f', b: 'f', 'B*': 'f*', 'b*': 'f*' };
const STROKES = new Set(['S', 's', 'B', 'b', 'B*', 'b*']);
export const isFilled = (paint: string): boolean => paint in FILLS;

/** The commands for the shape without the holes. Null: this shape cannot be cut. */
export function cutShape(strokes: Stroke[], paint: string, holes: Area[], matrix: Matrix): string | null {
  const back = inverse(matrix);
  if (!back) return null;
  const at = (point: Point): string => numbers(move(back, point));
  const isInside = ({ points }: Stroke): boolean => holes.some((hole) => holds(hole, boundsOf(points), NEARLY));
  const isHit = ({ points }: Stroke): boolean => holes.some((hole) => overlaps(boundsOf(points), hole) || points.some(([x, y]) => x > hole.x && x < hole.right && y > hole.y && y < hole.bottom));
  const rest = strokes.filter((stroke) => !isInside(stroke));
  const out: string[] = [];
  if (isFilled(paint)) {
    const parts: string[] = [];
    for (const stroke of rest) {
      if (!isHit(stroke)) {
        parts.push(stroke.raw);
        continue;
      }
      const box = boxOf(stroke);
      if (!box) return null;
      const left = turnsLeft(stroke.points);
      for (const { x, y, right, bottom } of holes.reduce((boxes, hole) => boxes.flatMap((part) => without(part, hole)), [box])) {
        const corners: Point[] = [[x, y], [right, y], [right, bottom], [x, bottom]];
        parts.push((left ? corners : corners.reverse()).map((corner, i) => `${at(corner)} ${i ? 'l' : 'm'}`).join(' ') + ' h');
      }
    }
    if (parts.length) out.push(...parts, FILLS[paint]!);
  }
  if (STROKES.has(paint)) {
    const close = paint.startsWith('s') || paint.startsWith('b');
    const parts: string[] = [];
    for (const stroke of rest) {
      if (!isHit(stroke)) {
        parts.push(stroke.raw + (close ? ' h' : ''));
        continue;
      }
      const lines = linesOf(stroke, close);
      if (!lines) return null;
      parts.push(...lines.flatMap((line) => cutLine(line, holes)).map(([from, to]) => `${at(from)} m ${at(to)} l`));
    }
    if (parts.length) out.push(...parts, 'S');
  }
  return out.join('\n');
}
