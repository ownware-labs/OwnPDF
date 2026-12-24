import { sideLength, type Corners, type Pixels } from './edges.ts';

/** Makes the paper in a photo a straight rectangle, as if the camera had looked from above. */

export interface Picture { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> }

/** The edge of the paper is never sharp, so this share of each side is cut off. */
const EDGE = 0.004;

/** Gives the place in the photo for a place on the straight page. Both sides of the page run from 0 to 1. */
export function perspective([a, b, c, d]: Corners): (u: number, v: number) => [number, number] {
  const [dx1, dx2, dx3] = [b.x - c.x, d.x - c.x, a.x - b.x + c.x - d.x];
  const [dy1, dy2, dy3] = [b.y - c.y, d.y - c.y, a.y - b.y + c.y - d.y];
  const under = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / under;
  const h = (dx1 * dy3 - dx3 * dy1) / under;
  const [ax, bx] = [b.x - a.x + g * b.x, d.x - a.x + h * d.x];
  const [ay, by] = [b.y - a.y + g * b.y, d.y - a.y + h * d.y];
  return (u, v) => {
    const w = g * u + h * v + 1;
    return [(ax * u + bx * v + a.x) / w, (ay * u + by * v + a.y) / w];
  };
}

export function straighten(photo: Pixels, corners: Corners): Picture {
  const width = Math.max(1, Math.round(Math.max(sideLength(corners[0], corners[1]), sideLength(corners[3], corners[2]))));
  const height = Math.max(1, Math.round(Math.max(sideLength(corners[1], corners[2]), sideLength(corners[0], corners[3]))));
  const place = perspective(corners);
  const out = new Uint8ClampedArray(width * height * 4);
  const [right, bottom] = [photo.width - 1, photo.height - 1];
  for (let y = 0, to = 0; y < height; y += 1) {
    const v = EDGE + ((y + 0.5) / height) * (1 - 2 * EDGE);
    for (let x = 0; x < width; x += 1, to += 4) {
      const [sx, sy] = place(EDGE + ((x + 0.5) / width) * (1 - 2 * EDGE), v);
      const [px, py] = [Math.max(0, Math.min(right, sx - 0.5)), Math.max(0, Math.min(bottom, sy - 0.5))];
      const [left, top] = [Math.floor(px), Math.floor(py)];
      const [over, down] = [px - left, py - top];
      const from = (top * photo.width + left) * 4;
      const [beside, below] = [left < right ? 4 : 0, top < bottom ? photo.width * 4 : 0];
      for (let channel = 0; channel < 3; channel += 1) {
        const i = from + channel;
        const upper = photo.data[i]! * (1 - over) + photo.data[i + beside]! * over;
        const lower = photo.data[i + below]! * (1 - over) + photo.data[i + below + beside]! * over;
        out[to + channel] = upper * (1 - down) + lower * down;
      }
      out[to + 3] = 255;
    }
  }
  return { width, height, data: out };
}
