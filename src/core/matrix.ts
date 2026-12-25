/** Moves points from one space of a PDF to another. A point [x, y] goes to [ax + cy + e, bx + dy + f]. */

export type Matrix = [number, number, number, number, number, number];
export type Point = readonly [number, number];
/** Four corners, one after another. */
export type Quad = readonly [Point, Point, Point, Point];

export const SAME: Matrix = [1, 0, 0, 1, 0, 0];

/** First the first matrix, then the second one. */
export const times = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix =>
  [a * g + b * i, a * h + b * j, c * g + d * i, c * h + d * j, e * g + f * i + k, e * h + f * j + l];
export const move = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];

/** The way back. Null: the matrix makes everything flat. */
export function inverse([a, b, c, d, e, f]: Matrix): Matrix | null {
  const size = a * d - b * c;
  if (Math.abs(size) < 1e-12) return null;
  return [d / size, -b / size, -c / size, a / size, (c * f - d * e) / size, (b * e - a * f) / size];
}

/** The box from one corner to the other, after the move. */
export const quadOf = (matrix: Matrix, x1: number, y1: number, x2: number, y2: number): Quad => [move(matrix, [x1, y1]), move(matrix, [x2, y1]), move(matrix, [x2, y2]), move(matrix, [x1, y2])];
