import type { ProblemCode } from './errors.ts';
import type { PageFacts } from './geometry.ts';

/** How strongly pictures are made smaller. Text and lines never change. */
export interface Squeeze { dpi: number; quality: number }
export type Level = 'light' | 'medium' | 'strong';

export const LEVELS: Record<Level, Squeeze> = {
  light: { dpi: 220, quality: 85 },
  medium: { dpi: 150, quality: 72 },
  strong: { dpi: 96, quality: 50 },
};

/** Steps for a target size, from gentle to strong. */
export const STEPS: Squeeze[] = [
  LEVELS.light, { dpi: 190, quality: 80 }, { dpi: 170, quality: 76 }, LEVELS.medium, { dpi: 130, quality: 66 }, { dpi: 110, quality: 58 },
  LEVELS.strong, { dpi: 84, quality: 44 }, { dpi: 72, quality: 38 }, { dpi: 60, quality: 32 }, { dpi: 48, quality: 26 },
];

/** The new size of a picture in pixels, given its size on paper in points. It never grows. */
export function shrunkSize(pixels: PageFacts, shown: PageFacts, dpi: number): PageFacts {
  const scale = Math.max((shown.width / 72) * dpi / pixels.width, (shown.height / 72) * dpi / pixels.height);
  // A very small step costs sharpness and saves nothing.
  if (!(scale < 0.92)) return { width: pixels.width, height: pixels.height };
  return { width: Math.max(1, Math.round(pixels.width * scale)), height: Math.max(1, Math.round(pixels.height * scale)) };
}

type PictureDict = Record<string, unknown>;
/** Stencils, pictures with one bit for each pixel, and print colours stay as they are: a JPEG would harm them. */
export const canShrink = (dict: PictureDict): boolean =>
  dict['/ImageMask'] !== true && !Array.isArray(dict['/Mask']) && dict['/BitsPerComponent'] !== 1 && dict['/ColorSpace'] !== '/DeviceCMYK';

const KEPT = ['/Type', '/Subtype', '/SMask', '/Mask', '/Interpolate', '/Intent', '/OC', '/StructParent'];
/** The entries of a picture that is a small JPEG now. */
export const smallPicture = (dict: PictureDict, { width, height }: PageFacts, grey: boolean): PictureDict => ({
  ...Object.fromEntries(KEPT.flatMap((name) => (dict[name] === undefined ? [] : [[name, dict[name]]]))),
  '/Width': width, '/Height': height, '/BitsPerComponent': 8, '/ColorSpace': grey ? '/DeviceGray' : '/DeviceRGB', '/Filter': '/DCTDecode',
});

/** Which file the user gets, and what they must know about it. "before" and "after" are the sizes in bytes. */
export function weighFile(before: number, after: number, maxBytes: number | null, guarded: boolean): { isNew: boolean; notes: ProblemCode[] } {
  const saves = after < before * 0.99;
  const misses = maxBytes !== null && Math.min(before, after) > maxBytes;
  // The original of a protected file still has its password, so only an open file can stay as it is.
  return { isNew: saves || guarded, notes: [...(misses ? ['over-target' as const] : []), ...(saves ? [] : ['already-small' as const])] };
}

/** A new picture replaces the old one only when it saves enough. */
export const isWorthIt = (oldBytes: number, newBytes: number): boolean => newBytes < oldBytes * 0.95;

/**
 * Finds the gentlest step that stays under a size limit. Step -1 leaves the pictures as they are.
 * It yields a step to measure and receives the size in bytes. When no step is small enough, the last one is the answer.
 */
export function* findStep(maxBytes: number, count: number): Generator<number, number, number> {
  if ((yield -1) <= maxBytes) return -1;
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((yield middle) <= maxBytes) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** Makes a picture smaller. Each new pixel is the average of the old pixels below it. Input and output are RGBA. */
export function shrinkPixels(from: Uint8ClampedArray, width: number, height: number, to: PageFacts): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(to.width * to.height * 4);
  const sums = new Float64Array(to.width * 4);
  const weights = new Float64Array(to.width);
  const columns = Uint32Array.from({ length: width }, (_, x) => Math.min(to.width - 1, Math.floor((x * to.width) / width)));
  let row = 0;
  const flush = () => {
    for (let x = 0; x < to.width; x += 1) {
      for (let part = 0; part < 4; part += 1) out[(row * to.width + x) * 4 + part] = Math.round(sums[x * 4 + part]! / (weights[x]! || 1));
    }
    sums.fill(0);
    weights.fill(0);
  };
  for (let y = 0; y < height; y += 1) {
    const next = Math.min(to.height - 1, Math.floor((y * to.height) / height));
    if (next !== row) {
      flush();
      row = next;
    }
    for (let x = 0, at = y * width * 4; x < width; x += 1, at += 4) {
      const column = columns[x]!;
      weights[column]! += 1;
      sums[column * 4]! += from[at]!;
      sums[column * 4 + 1]! += from[at + 1]!;
      sums[column * 4 + 2]! += from[at + 2]!;
      sums[column * 4 + 3]! += from[at + 3]!;
    }
  }
  flush();
  return out;
}

/** True when no pixel has a colour, so that one grey channel is enough. */
export function isGrey(pixels: Uint8ClampedArray): boolean {
  for (let i = 0; i < pixels.length; i += 4) {
    if (Math.abs(pixels[i]! - pixels[i + 1]!) > 2 || Math.abs(pixels[i + 1]! - pixels[i + 2]!) > 2) return false;
  }
  return true;
}
