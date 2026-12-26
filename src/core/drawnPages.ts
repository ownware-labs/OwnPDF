/** Some pages cannot be made right in any other way than as a picture. After that, the whole file is checked again. */

const MOST_ROUNDS = 4;

/** All pages to draw in the next round, the first one being 1. Null: there is nothing more to try, because a bad page is a picture already. */
export function nextPictures(drawn: ReadonlySet<number>, bad: number[], round: number): Set<number> | null {
  const next = new Set([...drawn, ...bad]);
  return round < MOST_ROUNDS && next.size > drawn.size ? next : null;
}

export const inOrder = (pages: Iterable<number>): number[] => [...pages].sort((a, b) => a - b);
