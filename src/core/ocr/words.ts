import { isWide, type PageText } from '../layout/page.ts';

/** Text that was read from a picture of a page. All places are in points from the upper left corner. */

/** "height" is the height of its ink, and "sure" goes from 0 to 100. */
export interface ReadWord { text: string; x: number; right: number; height: number; sure: number }
/** "from" and "to" are the ends of the line that the letters stand on. It can lean a little. */
export interface ReadLine { from: [number, number]; to: [number, number]; size: number; words: ReadWord[] }

export type OcrLanguage = 'eng' | 'msa' | 'chi_sim';
/** "scans": only pages that are pictures. "all": also the pictures on pages with text. */
export type OcrPages = 'scans' | 'all';

const areaShare = ({ width, height, pictures }: PageText): number =>
  pictures.reduce((sum, picture) => sum + Math.max(0, Math.min(width, picture.right) - Math.max(0, picture.x)) * Math.max(0, Math.min(height, picture.bottom) - Math.max(0, picture.y)), 0) / (width * height);

/** The pages that need work, starting at 1. A page that was read before already has hidden text. */
export function pagesToRead(pages: PageText[], which: OcrPages): number[] {
  return pages.flatMap((page, i) => {
    const letters = page.letters.filter((letter) => letter.text.trim() !== '');
    if (letters.some((letter) => letter.style.hidden)) return [];
    const share = areaShare(page);
    // Some scanners print a small line of real text over the picture.
    return !letters.length || share > 0.6 || (which === 'all' && share > 0.01) ? [i + 1] : [];
  });
}

const LEAST_SURE = 30;
/** A spot or a line in a picture often looks like a sign. */
const LEAST_SURE_SIGN = 60;

const hasWide = ({ words }: ReadLine): boolean => words.some(({ text }) => Array.from(text).some(isWide));
const ends = ({ words }: ReadLine) => ({ x: words[0]!.x, right: words.at(-1)!.right });

/** Tesseract sometimes finds a part of large letters a second time, as a small line inside them. */
function isInside(small: ReadLine, large: ReadLine): boolean {
  const middle = small.from[1] - 0.35 * small.size;
  const [inner, outer] = [ends(small), ends(large)];
  return large.size > 1.5 * small.size && inner.x >= outer.x - 1 && inner.right <= outer.right + 1 && middle > large.from[1] - 0.9 * large.size && middle < large.from[1];
}

/** Leaves out what is probably no text, and gives Chinese letters their real size. Tesseract gives them the distance between two lines. */
export function sureLines(lines: ReadLine[]): ReadLine[] {
  const sure = lines.flatMap((line) => {
    const words = line.words.filter(({ text, sure, x, right }) => text.trim() !== '' && right > x && sure >= (/[\p{L}\p{N}]/u.test(text) ? LEAST_SURE : LEAST_SURE_SIGN));
    if (!words.length) return [];
    return [{ ...line, words, size: hasWide({ ...line, words }) ? Math.min(line.size, 1.1 * Math.max(...words.map((word) => word.height))) : line.size }];
  });
  return sure.filter((line) => !sure.some((other) => isInside(line, other)));
}

const CHINESE_DIGIT = /[〇零一二三四五六七八九十]/;
/** The round zero of a Chinese year, such as 二〇二七, looks like a Latin letter. */
const roundZero = (words: ReadWord[]): ReadWord[] => words.map((word, i) => {
  const [before, after] = [words[i - 1]?.text.at(-1), words[i + 1]?.text[0]];
  return /^[O0○]$/i.test(word.text) && before && after && CHINESE_DIGIT.test(before) && CHINESE_DIGIT.test(after) ? { ...word, text: '〇' } : word;
});

/** Tesseract gives each Chinese word alone. Without this, a search for a longer term finds nothing. */
export function joinWide({ words, size }: ReadLine): ReadWord[] {
  const out: ReadWord[] = [];
  for (const word of roundZero(words)) {
    const last = out.at(-1);
    const near = last && word.x - last.right < size;
    if (near && isWide(Array.from(last.text).at(-1)!) && isWide(Array.from(word.text)[0]!)) out[out.length - 1] = { ...last, text: last.text + word.text, right: Math.max(last.right, word.right) };
    else out.push(word);
  }
  return out;
}
