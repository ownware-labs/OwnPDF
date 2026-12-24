import type { GreyMap } from './greyMap.ts';

/** Makes the paper white before the text is read. Without this, the grain of an empty page looks like thousands of signs, and a shadow hides words. */

const TILE = 64;
const WHITE = 255;
/** So much lighter than ink that it can only be paper. */
const PAPER = 225;
/** A tile that is much darker than the page is a dark band with light text, and no shadow. */
const SHADOW = 0.55;

/** The brightness that most of the lighter pixels have. Half of the pixels are enough to know it. */
function paperOf(histogram: Uint32Array, count: number): number {
  let seen = 0;
  for (let value = WHITE; value >= 0; value -= 1) {
    seen += histogram[value]!;
    if (seen >= count * 0.3) return Math.max(1, value);
  }
  return WHITE;
}

export function cleanPaper({ width, height, data }: GreyMap): GreyMap {
  const [columns, rows] = [Math.max(1, Math.ceil(width / TILE)), Math.max(1, Math.ceil(height / TILE))];
  const tiles = Array.from({ length: columns * rows }, () => new Uint32Array(256));
  const all = new Uint32Array(256);
  for (let y = 0, i = 0; y < height; y += 1) {
    const row = Math.floor(y / TILE) * columns;
    for (let x = 0; x < width; x += 1, i += 1) tiles[row + Math.floor(x / TILE)]![data[i]!]! += 1;
  }
  for (const tile of tiles) for (let value = 0; value < 256; value += 1) all[value]! += tile[value]!;
  const page = paperOf(all, data.length);
  const paper = tiles.map((tile) => {
    const own = paperOf(tile, tile.reduce((sum, count) => sum + count, 0));
    return own < SHADOW * page ? page : own;
  });
  const at = (column: number, row: number) => paper[Math.max(0, Math.min(rows - 1, row)) * columns + Math.max(0, Math.min(columns - 1, column))]!;

  const out = new Uint8Array(data.length);
  for (let y = 0, i = 0; y < height; y += 1) {
    const [row, down] = [Math.floor(y / TILE - 0.5), (y / TILE + 0.5) % 1];
    for (let x = 0; x < width; x += 1, i += 1) {
      const [column, over] = [Math.floor(x / TILE - 0.5), (x / TILE + 0.5) % 1];
      // The paper color between the middles of four tiles.
      const near = (at(column, row) * (1 - over) + at(column + 1, row) * over) * (1 - down) + (at(column, row + 1) * (1 - over) + at(column + 1, row + 1) * over) * down;
      const value = (data[i]! * WHITE) / near;
      out[i] = value >= PAPER ? WHITE : value;
    }
  }
  return { width, height, data: out };
}

const SPOT = 4;
/** The number "1" at the foot of a page has about twenty dark squares of this size. */
const FEWEST = 10;

/** True when more than dust is on a clean page. */
export function hasInk({ width, height, data }: GreyMap): boolean {
  let dark = 0;
  for (let y = 0; y + SPOT <= height; y += SPOT) {
    for (let x = 0; x + SPOT <= width; x += SPOT) {
      let sum = 0;
      for (let dy = 0; dy < SPOT; dy += 1) for (let dx = 0; dx < SPOT; dx += 1) sum += data[(y + dy) * width + x + dx]!;
      if (sum < 200 * SPOT * SPOT && (dark += 1) >= FEWEST) return true;
    }
  }
  return false;
}
