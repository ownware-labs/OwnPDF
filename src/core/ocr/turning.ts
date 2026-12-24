import type { Turn } from '../geometry.ts';
import type { GreyMap } from './greyMap.ts';
import type { ReadLine } from './words.ts';

/** Finds out which way up a page is. */

const SPOT = 4;
const roughness = (sums: number[]): number => sums.reduce((total, sum, i) => total + (i ? (sum - sums[i - 1]!) ** 2 : 0), 0) / sums.length;

/** Lines of text make dark and light stripes over the page. This looks which way the stripes go. */
function runsSideways({ width, height, data }: GreyMap): boolean {
  const [columns, rows] = [new Array<number>(Math.ceil(width / SPOT)).fill(0), new Array<number>(Math.ceil(height / SPOT)).fill(0)];
  for (let y = 0, i = 0; y < height; y += 1) {
    const row = Math.floor(y / SPOT);
    for (let x = 0; x < width; x += 1, i += 1) {
      if (data[i]! >= 160) continue;
      rows[row]! += 1;
      columns[Math.floor(x / SPOT)]! += 1;
    }
  }
  return roughness(columns) > 1.3 * roughness(rows);
}

/** The ways to turn a page, clockwise. The first one is the most likely. */
export const turnsToTry = (image: GreyMap): Turn[] => (runsSideways(image) ? [270, 90, 0, 180] : [0, 180, 90, 270]);

/** The number of letters that were read with good certainty. */
export const readScore = (lines: ReadLine[]): number =>
  lines.reduce((sum, line) => sum + line.words.reduce((part, word) => part + (word.sure >= 70 ? Array.from(word.text).filter((letter) => /[\p{L}\p{N}]/u.test(letter)).length : 0), 0), 0);

/** A page that stands right gives a good result at once. */
export const isDoubtful = (lines: ReadLine[]): boolean => {
  const letters = lines.reduce((sum, line) => sum + line.words.reduce((part, word) => part + word.text.length, 0), 0);
  return readScore(lines) < 20 || readScore(lines) < 0.6 * letters;
};

/** Used when no direction gives a good result. Another one must be clearly better than no turn. */
export function bestTurn(scores: ReadonlyMap<Turn, number>): Turn {
  const [turn, score] = [...scores].sort((a, b) => b[1] - a[1])[0]!;
  return score > 1.5 * (scores.get(0) ?? 0) + 10 ? turn : 0;
}
