import { paperGrid, paperRow } from '../paper.ts';
import type { GreyMap } from './greyMap.ts';

/** Makes the paper white before the text is read. Without this, the grain of an empty page looks like thousands of signs, and a shadow hides words. */

const WHITE = 255;
/** So much lighter than ink that it can only be paper. */
const PAPER = 225;
/** A tile that is much darker than the page is a dark band with light text, and no shadow. */
const SHADOW = 0.55;

export function cleanPaper({ width, height, data }: GreyMap): GreyMap {
  const { grid, page } = paperGrid(width, height, data);
  const light = { ...grid, values: grid.values.map((own) => (own < SHADOW * page ? page : own)) };
  const near = new Float32Array(width);
  const out = new Uint8Array(data.length);
  for (let y = 0, i = 0; y < height; y += 1) {
    paperRow(light, y, near);
    for (let x = 0; x < width; x += 1, i += 1) {
      const value = (data[i]! * WHITE) / near[x]!;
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
