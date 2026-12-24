/** Questions about the pixels of a picture, four bytes for each. */

interface Pixels { width: number; height: number; data: Uint8ClampedArray }

/** True when nothing is on the page. */
export const isWhite = ({ data }: Pixels): boolean => new Uint32Array(data.buffer, data.byteOffset, data.byteLength >> 2).every((pixel) => pixel === 0xffffffff);

/** True when the picture has no holes and no soft edges. The outer pixels do not count: they are only half covered. */
export function isSolid({ width, height, data }: Pixels): boolean {
  for (let y = 2; y < height - 2; y += 1) for (let x = 2; x < width - 2; x += 1) if (data[(y * width + x) * 4 + 3]! < 250) return false;
  return true;
}
