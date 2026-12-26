import { boundsOf } from '../content/areas.ts';
import type { Point } from '../matrix.ts';
import type { Rule } from './page.ts';

/** Finds the lines of tables in the drawings of a page. */

/** A corner of a drawing on the page as it is seen. "move": a new part starts here. "close": a line goes back to the start of the part. */
export interface PathPoint { point: Point; kind: 'move' | 'line' | 'curve'; close: boolean }

/** A filled shape that is thinner than this is a line. */
const THIN = 3;
const SHORTEST = 4;
/** A line that leans more than this is a part of a drawing. */
const LEANS = 0.7;

function ruleOf([x1, y1]: Point, [x2, y2]: Point): Rule[] {
  const [across, down] = [Math.abs(x2 - x1), Math.abs(y2 - y1)];
  if (Math.min(across, down) > LEANS || Math.max(across, down) < SHORTEST) return [];
  return [{ x: Math.min(x1, x2), right: Math.max(x1, x2), y: Math.min(y1, y2), bottom: Math.max(y1, y2) }];
}

function strokes(points: PathPoint[]): Rule[] {
  let start: Point = [0, 0];
  let last: Point = [0, 0];
  return points.flatMap(({ point, kind, close }) => {
    if (kind === 'move') start = point;
    const found = [...(kind === 'line' ? ruleOf(last, point) : []), ...(close ? ruleOf(point, start) : [])];
    last = point;
    return found;
  });
}

/** Some programs draw a line as a very thin filled box. One path can hold many of them. */
function bars(points: PathPoint[]): Rule[] {
  const starts = points.flatMap(({ kind }, i) => (kind === 'move' ? [i] : []));
  return starts.flatMap((from, i) => {
    const part = points.slice(from, starts[i + 1]);
    if (part.length < 4 || part.length > 5 || part.some(({ kind }) => kind === 'curve')) return [];
    const { x, right, y, bottom } = boundsOf(part.map(({ point }) => point));
    if (bottom - y <= THIN && right - x > THIN) return ruleOf([x, (y + bottom) / 2], [right, (y + bottom) / 2]);
    if (right - x <= THIN && bottom - y > THIN) return ruleOf([(x + right) / 2, y], [(x + right) / 2, bottom]);
    return [];
  });
}

/** The level and upright lines of one drawing. */
export const linesIn = (points: PathPoint[], isStroked: boolean): Rule[] => (isStroked ? strokes(points) : bars(points));
