/** Finds a sheet of paper in a photo. The paper must be lighter than the table below it. */

export interface Point { x: number; y: number }
/** The corners of the paper: upper left, upper right, lower right, lower left. */
export type Corners = [Point, Point, Point, Point];
export interface Pixels { width: number; height: number; data: Uint8ClampedArray | Uint8Array }

const SIDE = 256;

/** A small grey copy. Each value is the average of a block of pixels, so letters and grain nearly go away. */
function smallGrey({ width, height, data }: Pixels): { width: number; height: number; grey: Uint8Array; scale: number } {
  const scale = Math.max(1, Math.max(width, height) / SIDE);
  const [w, h] = [Math.max(1, Math.floor(width / scale)), Math.max(1, Math.floor(height / scale))];
  const grey = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [left, right, top, bottom] = [Math.floor(x * scale), Math.floor((x + 1) * scale), Math.floor(y * scale), Math.floor((y + 1) * scale)];
      let sum = 0;
      for (let py = top; py < bottom; py += 1) for (let px = left; px < right; px += 1) {
        const i = (py * width + px) * 4;
        sum += data[i]! * 0.299 + data[i + 1]! * 0.587 + data[i + 2]! * 0.114;
      }
      grey[y * w + x] = sum / Math.max(1, (right - left) * (bottom - top));
    }
  }
  return { width: w, height: h, grey, scale };
}

/** The brightness that best divides the pixels into a dark and a light group (the method of Otsu), and the distance between the two groups. */
export function divide(grey: Uint8Array): { limit: number; distance: number } {
  const histogram = new Uint32Array(256);
  let total = 0;
  for (const value of grey) {
    histogram[value]! += 1;
    total += value;
  }
  let [dark, darkSum, best, limit, distance] = [0, 0, 0, 0, 0];
  for (let value = 0; value < 255; value += 1) {
    dark += histogram[value]!;
    darkSum += value * histogram[value]!;
    const light = grey.length - dark;
    if (!dark || !light) continue;
    const gap = (total - darkSum) / light - darkSum / dark;
    const score = dark * light * gap * gap;
    if (score > best) [best, limit, distance] = [score, value, gap];
  }
  return { limit, distance };
}

/** The largest group of light pixels that touch each other. */
function largestLight(grey: Uint8Array, width: number, height: number, limit: number): { members: number[]; light: number } {
  const seen = new Uint8Array(grey.length);
  let members: number[] = [];
  let light = 0;
  for (let start = 0; start < grey.length; start += 1) {
    if (seen[start] || grey[start]! <= limit) continue;
    const group = [start];
    seen[start] = 1;
    for (let i = 0; i < group.length; i += 1) {
      const at = group[i]!;
      const [x, y] = [at % width, Math.floor(at / width)];
      for (const [near, inside] of [[at - 1, x > 0], [at + 1, x < width - 1], [at - width, y > 0], [at + width, y < height - 1]] as const) {
        if (!inside || seen[near] || grey[near]! <= limit) continue;
        seen[near] = 1;
        group.push(near);
      }
    }
    light += group.length;
    if (group.length > members.length) members = group;
  }
  return { members, light };
}

const areaOf = (corners: Corners): number => Math.abs(corners.reduce((sum, { x, y }, i) => {
  const next = corners[(i + 1) % 4]!;
  return sum + x * next.y - next.x * y;
}, 0)) / 2;

export const sideLength = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Null when no sheet is clear enough. Then the photo must stay whole, because a wrong cut loses text. */
export function findPaper(pixels: Pixels): Corners | null {
  const { width, height, grey, scale } = smallGrey(pixels);
  const { limit, distance } = divide(grey);
  if (distance < 40) return null;
  const { members, light } = largestLight(grey, width, height, limit);
  const share = members.length / grey.length;
  // Light parts beside the sheet can be the other half of the page, behind a dark band.
  if (share < 0.15 || light - members.length > members.length * 0.04) return null;

  const corner = (score: (x: number, y: number) => number): Point => {
    let best = -Infinity;
    let at = 0;
    for (const member of members) {
      const own = score(member % width, Math.floor(member / width));
      if (own > best) [best, at] = [own, member];
    }
    return { x: at % width, y: Math.floor(at / width) };
  };
  const [a, b, c, d] = [corner((x, y) => -x - y), corner((x, y) => x - y), corner((x, y) => x + y), corner((x, y) => y - x)];
  // The far side of the last pixel belongs to the paper as well.
  const found: Corners = [a, { x: b.x + 1, y: b.y }, { x: c.x + 1, y: c.y + 1 }, { x: d.x, y: d.y + 1 }];
  const area = areaOf(found);
  if (area > 0.96 * grey.length || members.length < 0.75 * area || members.length > 1.06 * area) return null;
  // A light half of a page looks like a sheet too, but then its sides are the sides of the photo.
  const onBorder = found.filter((point, i) => {
    const next = found[(i + 1) % 4]!;
    return ([['x', 0], ['x', width], ['y', 0], ['y', height]] as const).some(([axis, line]) => Math.abs(point[axis] - line) <= 2 && Math.abs(next[axis] - line) <= 2);
  });
  if (onBorder.length > 1) return null;
  const sides = found.map((point, i) => sideLength(point, found[(i + 1) % 4]!));
  if (Math.min(...sides) < 0.2 * Math.min(width, height)) return null;
  // Opposite sides of a sheet have about the same length, also when the camera looks from the side.
  if ([0, 1].some((i) => Math.max(sides[i]!, sides[i + 2]!) > 1.8 * Math.min(sides[i]!, sides[i + 2]!))) return null;
  return found.map(({ x, y }) => ({ x: x * scale, y: y * scale })) as Corners;
}
