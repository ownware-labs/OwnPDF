/** Two pages that stand beside each other on the screen. Null: this file has no page there. */
export interface Pair { old: number | null; new: number | null }

/** Puts pages with many equal words beside each other. "shared" counts the equal words, by old page and new page. Both start at 1. */
export function pairPages(olds: number, news: number, shared: ReadonlyMap<number, ReadonlyMap<number, number>>): Pair[] {
  const wide = news + 2;
  // The best sum of equal words for the pages from here to the end.
  const best = new Uint32Array((olds + 2) * wide);
  const weight = (i: number, j: number) => shared.get(i)?.get(j) ?? 0;
  for (let i = olds; i >= 1; i -= 1) {
    for (let j = news; j >= 1; j -= 1) best[i * wide + j] = Math.max(best[(i + 1) * wide + j]!, best[i * wide + j + 1]!, weight(i, j) + best[(i + 1) * wide + j + 1]!);
  }
  const out: Pair[] = [];
  let [oldFrom, newFrom] = [1, 1];
  // Pages between two pairs share nothing. They stand beside each other in order, as long as both files have one.
  const fill = (oldTo: number, newTo: number) => {
    for (; oldFrom < oldTo || newFrom < newTo; [oldFrom, newFrom] = [oldFrom + 1, newFrom + 1]) out.push({ old: oldFrom < oldTo ? oldFrom : null, new: newFrom < newTo ? newFrom : null });
    [oldFrom, newFrom] = [oldTo + 1, newTo + 1];
  };
  let [i, j] = [1, 1];
  while (i <= olds && j <= news) {
    const here = best[i * wide + j]!;
    if (weight(i, j) > 0 && here === weight(i, j) + best[(i + 1) * wide + j + 1]!) {
      fill(i, j);
      out.push({ old: i, new: j });
      [i, j] = [i + 1, j + 1];
    } else if (here === best[(i + 1) * wide + j]!) i += 1;
    else j += 1;
  }
  fill(olds + 1, news + 1);
  return out;
}
