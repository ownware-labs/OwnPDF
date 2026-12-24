/** Finds what is different between two lists. Equal numbers stand for equal words. */

/** The words from "a" to "aEnd" of the first list stand where the second list has "b" to "bEnd". One of the two can be empty. */
export interface Edit { a: number; aEnd: number; b: number; bEnd: number }

/** Below this many pairs of words, every pair is looked at. Above it, words that both sides have only once divide the work. */
const EASY = 1_000_000;
const HARDEST = 16_000_000;
/** A row of words is a better sign than one word: Chinese text uses the same letters again and again. */
const ROWS = [8, 4, 2, 1];

type Part = readonly [a: number, aEnd: number, b: number, bEnd: number];

/** Places where the same row of "count" words is in both parts exactly once. */
function meetings(x: number[], y: number[], [a, aEnd, b, bEnd]: Part, count: number): [number, number][] {
  const seen = new Map<string, { at: number; times: number; other: number; others: number }>();
  for (let i = a; i + count <= aEnd; i += 1) {
    const name = x.slice(i, i + count).join(' ');
    const known = seen.get(name);
    if (known) known.times += 1;
    else seen.set(name, { at: i, times: 1, other: -1, others: 0 });
  }
  for (let j = b; j + count <= bEnd; j += 1) {
    const known = seen.get(y.slice(j, j + count).join(' '));
    if (known) [known.other, known.others] = [j, known.others + 1];
  }
  return [...seen.values()].flatMap(({ at, times, other, others }) => (times === 1 && others === 1 ? [[at, other] as [number, number]] : []));
}

/** The longest row of meetings that goes forward in both lists. The meetings come in the order of the first list. */
function forward(pairs: [number, number][]): [number, number][] {
  const ends: number[] = [];
  const before: number[] = [];
  for (const [i, [, at]] of pairs.entries()) {
    let [low, high] = [0, ends.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (pairs[ends[middle]!]![1] < at) low = middle + 1;
      else high = middle;
    }
    before.push(low ? ends[low - 1]! : -1);
    ends[low] = i;
  }
  const out: [number, number][] = [];
  for (let i = ends.at(-1) ?? -1; i >= 0; i = before[i]!) out.push(pairs[i]!);
  return out.reverse();
}

/** The longest common text of two short parts, by looking at every pair. */
function common(x: number[], y: number[], [a, aEnd, b, bEnd]: Part, add: (edit: Edit) => void): void {
  const [rows, cols] = [aEnd - a, bEnd - b];
  const wide = cols + 1;
  const length = new Uint16Array((rows + 1) * wide);
  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = cols - 1; j >= 0; j -= 1) {
      const at = i * wide + j;
      length[at] = x[a + i] === y[b + j] ? length[at + wide + 1]! + 1 : Math.max(length[at + wide]!, length[at + 1]!);
    }
  }
  let [i, j] = [0, 0];
  for (;;) {
    const [fromI, fromJ] = [i, j];
    while (i < rows && j < cols && x[a + i] !== y[b + j]) {
      if (length[(i + 1) * wide + j]! >= length[i * wide + j + 1]!) i += 1;
      else j += 1;
    }
    if (i === rows || j === cols) {
      if (fromI < rows || fromJ < cols) add({ a: a + fromI, aEnd, b: b + fromJ, bEnd });
      return;
    }
    if (i > fromI || j > fromJ) add({ a: a + fromI, aEnd: a + i, b: b + fromJ, bEnd: b + j });
    [i, j] = [i + 1, j + 1];
  }
}

function search(x: number[], y: number[], [aStart, aStop, bStart, bStop]: Part, add: (edit: Edit) => void): void {
  let [a, aEnd, b, bEnd] = [aStart, aStop, bStart, bStop];
  while (a < aEnd && b < bEnd && x[a] === y[b]) [a, b] = [a + 1, b + 1];
  while (a < aEnd && b < bEnd && x[aEnd - 1] === y[bEnd - 1]) [aEnd, bEnd] = [aEnd - 1, bEnd - 1];
  if (a === aEnd && b === bEnd) return;
  const work = (aEnd - a) * (bEnd - b);
  const part: Part = [a, aEnd, b, bEnd];
  if (!work) return add({ a, aEnd, b, bEnd });
  if (work > EASY) {
    for (const count of ROWS) {
      const path = forward(meetings(x, y, part, count));
      if (!path.length) continue;
      let [i, j] = [a, b];
      for (const [nextA, nextB] of path) {
        // The rows of words can lie over each other.
        if (nextA < i || nextB < j) continue;
        search(x, y, [i, nextA, j, nextB], add);
        [i, j] = [nextA + count, nextB + count];
      }
      return search(x, y, [i, aEnd, j, bEnd], add);
    }
  }
  if (work > HARDEST) return add({ a, aEnd, b, bEnd });
  common(x, y, part, add);
}

/** The edits in order. Between two edits there is always at least one equal word. */
export function diff(x: number[], y: number[]): Edit[] {
  const out: Edit[] = [];
  search(x, y, [0, x.length, 0, y.length], (edit) => {
    const last = out.at(-1);
    if (last && last.aEnd === edit.a && last.bEnd === edit.b) [last.aEnd, last.bEnd] = [edit.aEnd, edit.bEnd];
    else out.push(edit);
  });
  return out;
}
