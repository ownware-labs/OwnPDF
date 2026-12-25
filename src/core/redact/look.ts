import type { Pixels } from '../compare/look.ts';
import type { Area } from '../layout/page.ts';

/** Looks at pictures of a page to find out if an area is really empty. */

const colorOf = (color: string): [number, number, number] => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) as [number, number, number];
export { colorOf };

/** Paints areas in one color. "more" makes them larger, in points. */
export function cover({ width, height, data }: Pixels, areas: readonly Area[], scale: number, color: string, more = 0): void {
  const [red, green, blue] = colorOf(color);
  for (const area of areas) {
    const [left, right] = [Math.max(0, Math.floor((area.x - more) * scale)), Math.min(width, Math.ceil((area.right + more) * scale))];
    const [top, bottom] = [Math.max(0, Math.floor((area.y - more) * scale)), Math.min(height, Math.ceil((area.bottom + more) * scale))];
    for (let y = top; y < bottom; y += 1) for (let at = (y * width + left) * 4; at < (y * width + right) * 4; at += 4) [data[at], data[at + 1], data[at + 2], data[at + 3]] = [red, green, blue, 255];
  }
}

/** A step in the color that an eye can see. */
const STEP = 40;
/** Letters and drawings have many short edges. A line or a box has a few long ones. Both numbers are in points. */
const SHORT = 4;
const FEWEST = 24;

/** True when there is something in the area that looks like letters or like a drawing. Plain color, soft changes of color, lines and boxes are fine. */
export function hasSigns({ width, height, data }: Pixels, area: Area, scale: number): boolean {
  const [left, right] = [Math.max(0, Math.ceil(area.x * scale) + 1), Math.min(width, Math.floor(area.right * scale) - 1)];
  const [top, bottom] = [Math.max(0, Math.ceil(area.y * scale) + 1), Math.min(height, Math.floor(area.bottom * scale) - 1)];
  const isStep = (at: number, other: number): boolean => [0, 1, 2].some((channel) => Math.abs(data[at + channel]! - data[other + channel]!) > STEP);
  let sum = 0;
  for (let y = top + 1; y < bottom; y += 1) {
    let run = 0;
    for (let x = left; x <= right; x += 1) {
      const at = (y * width + x) * 4;
      if (x < right && isStep(at, at - width * 4)) run += 1;
      else {
        // The end of an upright line, or a corner, has only one or two such pixels.
        if (run > 0 && run < SHORT * scale) sum += 1;
        run = 0;
      }
    }
  }
  return sum > FEWEST;
}
