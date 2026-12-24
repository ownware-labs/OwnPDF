import type { Turn } from '../geometry.ts';

/** Pictures with one byte for each pixel, as OCR wants them. */

export interface GreyMap { width: number; height: number; data: Uint8Array }

export function toGrey(rgba: Uint8ClampedArray, width: number, height: number): GreyMap {
  const data = new Uint8Array(width * height);
  for (let i = 0, from = 0; i < data.length; i += 1, from += 4) data[i] = (rgba[from]! * 77 + rgba[from + 1]! * 151 + rgba[from + 2]! * 28) >> 8;
  return { width, height, data };
}

/** Turns the picture clockwise. */
export function turnGrey({ width, height, data }: GreyMap, turn: Turn): GreyMap {
  if (turn === 0) return { width, height, data };
  const out = new Uint8Array(data.length);
  if (turn === 180) {
    for (let i = 0; i < data.length; i += 1) out[data.length - 1 - i] = data[i]!;
    return { width, height, data: out };
  }
  for (let y = 0, i = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, i += 1) out[turn === 90 ? x * height + (height - 1 - y) : (width - 1 - x) * height + y] = data[i]!;
  }
  return { width: height, height: width, data: out };
}

/** Half as wide and half as high. Four times faster to read. */
export function halfGrey({ width, height, data }: GreyMap): GreyMap {
  const [w, h] = [width >> 1, height >> 1];
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const at = y * 2 * width + x * 2;
      out[y * w + x] = (data[at]! + data[at + 1]! + data[at + width]! + data[at + width + 1]!) >> 2;
    }
  }
  return { width: w, height: h, data: out };
}

/** A PGM file: the most simple picture file that Tesseract opens. */
export function pgmFile({ width, height, data }: GreyMap): Uint8Array {
  const head = Uint8Array.from(`P5\n${width} ${height}\n255\n`, (letter) => letter.charCodeAt(0));
  const out = new Uint8Array(head.length + data.length);
  out.set(head);
  out.set(data, head.length);
  return out;
}
