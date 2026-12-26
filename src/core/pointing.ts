import type { Unit } from './marks.ts';

/** What the arrow keys and the pointer mean in every editor. */

const STEPS = new Map<string, Unit>([['ArrowLeft', [-1, 0]], ['ArrowRight', [1, 0]], ['ArrowUp', [0, -1]], ['ArrowDown', [0, 1]]]);

/** How many points an arrow key moves something to the right and down: one, or ten with Shift. Null: it is another key. */
export function keyStep(key: string, isFast: boolean): Unit | null {
  const step = STEPS.get(key);
  if (!step) return null;
  return isFast ? [step[0] * 10, step[1] * 10] : step;
}

/** A hand moves the pointer a little while it presses. "scale" is the size of one unit on the screen. */
export const isPress = (from: Readonly<Unit>, to: Readonly<Unit>, scale = 1): boolean => Math.hypot(to[0] - from[0], to[1] - from[1]) * scale < 4;
