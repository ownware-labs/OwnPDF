import type { Range } from './ranges.ts';

/**
 * Finds the longest run of pages that stays under a size limit, again and again until the end.
 * It is a generator so that it stays pure: it yields a range to measure and receives the size in bytes.
 */
export function* splitBySize(pageCount: number, maxBytes: number): Generator<Range, Range[], number> {
  const out: Range[] = [];
  let from = 1;
  while (from <= pageCount) {
    const whole = yield { from, to: pageCount };
    if (whole <= maxBytes || from === pageCount) {
      out.push({ from, to: pageCount });
      break;
    }
    // One page always fits, even when it is over the limit on its own: it cannot be cut further.
    let good = from;
    let bad = pageCount;
    const guess = from + Math.floor(((pageCount - from + 1) * maxBytes) / whole) - 1;
    let probe = Math.min(Math.max(guess, from + 1), bad - 1);
    while (bad - good > 1) {
      if (probe <= good || probe >= bad) probe = Math.floor((good + bad) / 2);
      const size = yield { from, to: probe };
      if (size <= maxBytes) good = probe;
      else bad = probe;
      probe = Math.floor((good + bad) / 2);
    }
    out.push({ from, to: good });
    from = good + 1;
  }
  return out;
}
