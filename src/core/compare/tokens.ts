import { isWide, leaning, type Area, type PageText } from '../layout/page.ts';
import { linesOf, type ReadLine } from '../layout/story.ts';

/** The words of two files in reading order, each with its place on the page. */

/** "key": words with the same key are the same word. "first": the word starts a line. "areas" has two parts when a line ends inside the word. */
export interface Token { key: string; text: string; page: number; areas: Area[]; spaced: boolean; first: boolean }
/** "text" goes through all pages. "edges" holds the titles and page numbers of each page on their own, because they stand between two halves of a sentence. */
export interface FileTokens { text: Token[]; edges: Token[][]; empty: number[] }

const ABOVE = 0.8;
const BELOW = 0.2;

/** The place of a word on the page as it is seen. A turned line has its places from before the turn. */
function placeOf(x: number, right: number, { base, size }: { base: number; size: number }, angle: number): Area {
  const [y, bottom] = [base - ABOVE * size, base + BELOW * size];
  if (!leaning(angle)) return { x, y, right, bottom };
  const turn = (angle * Math.PI) / 180;
  const corners = [[x, y], [right, y], [right, bottom], [x, bottom]].map(([a, b]) => [a! * Math.cos(turn) + b! * Math.sin(turn), b! * Math.cos(turn) - a! * Math.sin(turn)] as const);
  const [xs, ys] = [corners.map(([a]) => a), corners.map(([, b]) => b)];
  return { x: Math.min(...xs), y: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

const wordsOf = (lines: ReadLine[], page: number): Token[] => lines.flatMap(({ line, angle }) => line.words.map((word, i): Token => {
  const text = word.text.normalize('NFC');
  return { key: text, text, page, areas: [placeOf(word.x, word.right, line, angle)], spaced: word.spaced, first: i === 0 };
}));

const DIVIDED = /\p{L}[-‐\u00ad]$/u;

/** Puts a word together that the end of a line divides. "known" tells if the hyphen belongs to the word. */
function whole(tokens: Token[], known: ReadonlySet<string>): Token[] {
  const out: Token[] = [];
  for (const token of tokens) {
    const last = out.at(-1);
    if (last && token.first && DIVIDED.test(last.text) && /^\p{Ll}/u.test(token.text)) {
      const [short, long] = [last.text.slice(0, -1) + token.text, last.text + token.text];
      const text = !known.has(short) && known.has(long) ? long : short;
      out[out.length - 1] = { ...last, key: text, text, areas: [...last.areas, ...token.areas] };
    } else out.push(token);
  }
  return out;
}

export function tokensOf(files: PageText[][]): FileTokens[] {
  const parts = linesOf(files).map((pages) => pages.map(({ text, edges }, i) => ({ text: wordsOf(text, i + 1), edges: wordsOf(edges, i + 1) })));
  const known = new Set(parts.flatMap((pages) => pages.flatMap(({ text }) => text.map((token) => token.text))));
  return parts.map((pages) => ({
    text: whole(pages.flatMap(({ text }) => text), known), edges: pages.map(({ edges }) => edges),
    empty: pages.flatMap(({ text, edges }, i) => (text.length || edges.length ? [] : [i + 1])),
  }));
}

/** Words as a person reads them. Chinese letters have no space between them. */
export function textOf(tokens: Token[]): string {
  let out = '';
  for (const { text, spaced } of tokens) out += (out && spaced && !(isWide(out.slice(-1)) && isWide(text)) ? ' ' : '') + text;
  return out;
}

/** One area for the words that stand beside each other on one line. */
export function areasOf(tokens: Token[]): Area[] {
  const out: Area[] = [];
  for (const area of tokens.flatMap((token) => token.areas)) {
    const last = out.at(-1);
    const height = area.bottom - area.y;
    const beside = last && Math.abs(last.y - area.y) < 0.3 * height && Math.abs(last.bottom - area.bottom) < 0.3 * height && area.x >= last.x && area.x - last.right < 1.2 * height;
    if (beside) out[out.length - 1] = { x: last.x, y: Math.min(last.y, area.y), right: Math.max(last.right, area.right), bottom: Math.max(last.bottom, area.bottom) };
    else out.push(area);
  }
  return out;
}
