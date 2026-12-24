import type { Box, PageFacts } from './geometry.ts';

/** Nine places on a page: top, middle, bottom and left, centre, right. */
export const SPOTS = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'] as const;
export type Spot = (typeof SPOTS)[number];

const SHARE: Record<string, number> = { t: 0, m: 0.5, b: 1, l: 0, c: 0.5, r: 1 };

/** Puts a turned box at one of the nine places, so that its corners stay inside the margin. The box itself is given before the turn. */
export function placeAt(spot: Spot, size: PageFacts, angle: number, page: PageFacts, margin: number): Box {
  const turn = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const outer = { width: size.width * cos + size.height * sin, height: size.width * sin + size.height * cos };
  const middle = (length: number, need: number, share: number): number => {
    const free = length - need - 2 * margin;
    return free > 0 ? margin + need / 2 + free * share : length / 2;
  };
  return {
    ...size,
    x: middle(page.width, outer.width, SHARE[spot[1]!]!) - size.width / 2,
    y: middle(page.height, outer.height, SHARE[spot[0]!]!) - size.height / 2,
  };
}

/** The same place on the page that lies opposite in an open book. */
export const mirror = (spot: Spot): Spot => (spot.endsWith('l') ? `${spot[0]}r` : spot.endsWith('r') ? `${spot[0]}l` : spot) as Spot;
