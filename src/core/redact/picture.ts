import type { Dict, PdfObjects } from '../archive/objects.ts';
import type { Pixels } from '../compare/look.ts';
import type { Quad } from '../matrix.ts';

/** Paints holes into the pixels of a picture and stores it again. */

/** One pixel more on each side, because readers mix the colors of pixels that stand side by side. */
const EDGE = 1;

/** The first and the last pixel of each row that a hole covers. A hole can be turned, so its rows can differ. */
function* rowsOf(hole: Quad, width: number, height: number): Generator<[number, number, number]> {
  // A picture counts its rows from above.
  const corners = hole.map(([x, y]) => [x * width, (1 - y) * height] as const);
  const [top, bottom] = [Math.min(...corners.map(([, y]) => y)), Math.max(...corners.map(([, y]) => y))];
  for (let row = Math.max(0, Math.floor(top - EDGE)); row < Math.min(height, Math.ceil(bottom + EDGE)); row += 1) {
    const [low, high] = [Math.max(row - EDGE, top), Math.min(row + 1 + EDGE, bottom)];
    const xs = corners.flatMap(([x, y], i) => {
      const [nx, ny] = corners[(i + 1) % 4]!;
      const inside = y >= low && y <= high ? [x] : [];
      return [...inside, ...[low, high].flatMap((line) => ((y < line) !== (ny < line) ? [x + ((line - y) / (ny - y)) * (nx - x)] : []))];
    });
    if (!xs.length) continue;
    const [from, to] = [Math.max(0, Math.floor(Math.min(...xs) - EDGE)), Math.min(width, Math.ceil(Math.max(...xs) + EDGE))];
    if (from < to) yield [row, from, to];
  }
}

/** Changes the pixels in place. */
export function paintHoles({ width, height, data }: Pixels, holes: Quad[], [red, green, blue]: readonly [number, number, number]): void {
  for (const hole of holes) for (const [row, from, to] of rowsOf(hole, width, height)) {
    for (let at = (row * width + from) * 4; at < (row * width + to) * 4; at += 4) [data[at], data[at + 1], data[at + 2], data[at + 3]] = [red, green, blue, 255];
  }
}

/** The pixels without any loss: one bit, one byte or three bytes for each pixel, whatever is enough. */
export function packPixels({ width, height, data }: Pixels): { data: Uint8Array; bits: 1 | 8; space: '/DeviceGray' | '/DeviceRGB' } {
  let [isGrey, isSharp] = [true, true];
  for (let i = 0; i < data.length && isGrey; i += 4) {
    if (data[i] !== data[i + 1] || data[i] !== data[i + 2]) isGrey = false;
    else if (data[i] !== 0 && data[i] !== 255) isSharp = false;
  }
  if (!isGrey) return { data: Uint8Array.from({ length: width * height * 3 }, (_, i) => data[Math.floor(i / 3) * 4 + (i % 3)]!), bits: 8, space: '/DeviceRGB' };
  if (!isSharp) return { data: Uint8Array.from({ length: width * height }, (_, i) => data[i * 4]!), bits: 8, space: '/DeviceGray' };
  const row = Math.ceil(width / 8);
  const out = new Uint8Array(row * height);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (data[(y * width + x) * 4]) out[y * row + (x >> 3)]! |= 128 >> (x & 7);
  return { data: out, bits: 1, space: '/DeviceGray' };
}

/** How a picture is stored. "photo": some loss does not matter, because it has it already. "mask": its other part, which says where the picture can be seen. */
export interface PictureKind { stencil: boolean; photo: boolean; mask: { ref: string; key: '/SMask' | '/Mask' } | null }

/** Null: this picture has a feature that a new one cannot have. */
export function pictureKind(objects: PdfObjects, picture: Dict): PictureKind | null {
  const [soft, hard] = [picture['/SMask'], picture['/Mask']];
  if (Array.isArray(objects.get(hard)) || (objects.number(picture['/SMaskInData']) ?? 0) > 0 || objects.dict(soft)?.['/Matte']) return null;
  const filters = Array.isArray(objects.get(picture['/Filter'])) ? objects.list(picture['/Filter']) : [picture['/Filter']];
  const last = objects.name(filters.at(-1));
  const key = objects.isStream(soft) ? '/SMask' : objects.isStream(hard) ? '/Mask' : null;
  return { stencil: objects.get(picture['/ImageMask']) === true, photo: last === '/DCTDecode' || last === '/JPXDecode', mask: key && { key, ref: picture[key] as string } };
}

/** What the new picture keeps from the old one. */
export const keptOf = (picture: Dict): Dict => Object.fromEntries(['/Interpolate', '/Intent'].flatMap((key) => (picture[key] === undefined ? [] : [[key, picture[key]]])));
