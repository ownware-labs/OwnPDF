import { paperGrid, paperRow, type Grid } from '../paper.ts';
import type { Picture } from './straighten.ts';

/** Changes the look of a photographed page: white paper, no shadow, and grey or only black on request. */

/** "photo" leaves the colors of the camera as they are. */
export type ScanLook = 'photo' | 'colour' | 'grey' | 'black';

const WHITE = 255;
const PAPER = 228;
const INK = 178;
const SHADOW = 0.45;
/** Paper has the same tint in every tile. A tile with another tint is a colored box or a picture. */
const TINT = 0.09;

/** Gives the tiles that show no paper the light of the tiles around them. */
function fillGaps(grid: Grid, isPaper: boolean[]): Grid {
  const values = [...grid.values];
  const known = [...isPaper];
  if (!known.includes(true)) return grid;
  while (known.includes(false)) {
    const found: [number, number][] = [];
    for (let i = 0; i < values.length; i += 1) {
      if (known[i]) continue;
      const [column, row] = [i % grid.columns, Math.floor(i / grid.columns)];
      const near = [[column - 1, row], [column + 1, row], [column, row - 1], [column, row + 1]]
        .filter(([x, y]) => x! >= 0 && y! >= 0 && x! < grid.columns && y! < grid.rows && known[y! * grid.columns + x!]).map(([x, y]) => values[y! * grid.columns + x!]!);
      if (near.length) found.push([i, near.reduce((sum, value) => sum + value, 0) / near.length]);
    }
    for (const [i, value] of found) {
      values[i] = value;
      known[i] = true;
    }
  }
  return { ...grid, values };
}

/** The light on the paper for red, green and blue. This also takes away the yellow tint of a lamp. */
function lightOf({ width, height, data }: Picture): Grid[] {
  const channels = [0, 1, 2].map((channel) => paperGrid(width, height, data, channel, 4));
  const isPaper = channels[0]!.grid.values.map((_, i) => {
    const shares = channels.map(({ grid, page }) => grid.values[i]! / page);
    return Math.min(...shares) > SHADOW && Math.max(...shares) - Math.min(...shares) < TINT * Math.max(...shares);
  });
  return channels.map(({ grid }) => fillGaps(grid, isPaper));
}

/** Changes the picture itself, because a second copy of a large photo costs much memory. */
export function applyLook(picture: Picture, look: ScanLook): Picture {
  if (look === 'photo') return picture;
  const { width, height, data } = picture;
  const light = lightOf(picture);
  const [red, green, blue] = [new Float32Array(width), new Float32Array(width), new Float32Array(width)];
  const near = [red, green, blue];
  for (let y = 0, i = 0; y < height; y += 1) {
    light.forEach((grid, channel) => paperRow(grid, y, near[channel]!));
    for (let x = 0; x < width; x += 1, i += 4) {
      let r = Math.min(WHITE, (data[i]! * WHITE) / red[x]!);
      let g = Math.min(WHITE, (data[i + 1]! * WHITE) / green[x]!);
      let b = Math.min(WHITE, (data[i + 2]! * WHITE) / blue[x]!);
      if (look !== 'colour') r = g = b = r * 0.299 + g * 0.587 + b * 0.114;
      if (look === 'black') r = g = b = r < INK ? 0 : WHITE;
      else if (Math.min(r, g, b) >= PAPER) r = g = b = WHITE;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  }
  return picture;
}

/** One bit for each pixel, eight in a byte. Each row starts a new byte. A set bit is white. */
export function toBits({ width, height, data }: Picture): Uint8Array {
  const row = Math.ceil(width / 8);
  const bits = new Uint8Array(row * height);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (data[(y * width + x) * 4]! >= 128) bits[y * row + (x >> 3)]! |= 0x80 >> (x & 7);
  return bits;
}
