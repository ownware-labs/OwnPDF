import { rowsOf } from '../layout/lines.ts';
import { leaning, type PageText } from '../layout/page.ts';
import type { ReadLine } from '../ocr/words.ts';

/** The words of a page that becomes a picture, as lines for an invisible layer. Turned text is left out. */
export const hiddenLines = ({ letters }: PageText): ReadLine[] =>
  rowsOf(letters.filter((letter) => leaning(letter.angle) === 0), []).flatMap(({ base, pieces }) => pieces.map((piece) => ({
    from: [piece.x, base], to: [piece.right, base], size: piece.size,
    words: piece.words.map(({ text, x, right }) => ({ text, x, right, height: piece.size, sure: 100 })),
  })));
