/** Finds how bright the paper is in each part of a photographed or scanned page. */

const WHITE = 255;
const TILE = 64;

/** One number for each tile of the page. */
export interface Grid { columns: number; rows: number; values: number[] }

/** The brightness that most of the lighter pixels have. */
export function paperOf(histogram: Uint32Array): number {
  const count = histogram.reduce((sum, pixels) => sum + pixels, 0);
  let seen = 0;
  for (let value = WHITE; value >= 0; value -= 1) {
    seen += histogram[value]!;
    if (seen >= count * 0.3) return Math.max(1, value);
  }
  return WHITE;
}

/** The paper of each tile, and of the whole page. "step" is the distance between two values of one channel, and "from" is the first one. */
export function paperGrid(width: number, height: number, data: ArrayLike<number>, from = 0, step = 1): { grid: Grid; page: number } {
  const [columns, rows] = [Math.max(1, Math.ceil(width / TILE)), Math.max(1, Math.ceil(height / TILE))];
  const tiles = Array.from({ length: columns * rows }, () => new Uint32Array(256));
  for (let y = 0, i = from; y < height; y += 1) {
    const row = Math.floor(y / TILE) * columns;
    for (let x = 0; x < width; x += 1, i += step) tiles[row + Math.floor(x / TILE)]![data[i]!]! += 1;
  }
  const all = new Uint32Array(256);
  for (const tile of tiles) for (let value = 0; value < 256; value += 1) all[value]! += tile[value]!;
  return { grid: { columns, rows, values: tiles.map(paperOf) }, page: paperOf(all) };
}

/** The paper along one row of pixels, blended between the middles of the tiles. */
export function paperRow({ columns, rows, values }: Grid, y: number, out: Float32Array): void {
  const at = (column: number, row: number) => values[Math.max(0, Math.min(rows - 1, row)) * columns + Math.max(0, Math.min(columns - 1, column))]!;
  const [row, down] = [Math.floor(y / TILE - 0.5), (y / TILE + 0.5) % 1];
  for (let x = 0; x < out.length; x += 1) {
    const [column, over] = [Math.floor(x / TILE - 0.5), (x / TILE + 0.5) % 1];
    out[x] = (at(column, row) * (1 - over) + at(column + 1, row) * over) * (1 - down) + (at(column, row + 1) * (1 - over) + at(column + 1, row + 1) * over) * down;
  }
}
