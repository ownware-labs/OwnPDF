import type { Letter, PageText, Rule, Style } from '../src/core/layout/page.ts';

/** Makes the letters of a page for tests. Each letter is half as wide as it is high, and a Chinese one is as wide as it is high. */

export const plainStyle: Style = { size: 10, font: 'Arial', bold: false, italic: false, color: '#000000', hidden: false };

export function typed(text: string, x: number, base: number, style: Partial<Style> = {}): Letter[] {
  const own = { ...plainStyle, ...style };
  let at = x;
  return Array.from(text).map((letter) => {
    const width = own.size * (/[\u2e80-\uffef]/.test(letter) ? 1 : 0.5);
    at += width;
    return { text: letter, x: at - width, right: at, base, angle: 0, style: own };
  });
}

/** Lines one below the other. */
export const block = (lines: string[], x: number, base: number, style: Partial<Style> = {}, step = 12): Letter[] => lines.flatMap((line, i) => typed(line, x, base + i * step, style));

export const pageOf = (letters: Letter[], extra: Partial<PageText> = {}): PageText => ({ width: 595, height: 842, letters, rules: [], links: [], pictures: [], ...extra });

/** The lines of a full grid. */
export function grid(xs: number[], ys: number[]): Rule[] {
  const [left, right, top, bottom] = [xs[0]!, xs.at(-1)!, ys[0]!, ys.at(-1)!];
  return [...ys.map((y) => ({ x: left, right, y, bottom: y })), ...xs.map((x) => ({ x, right: x, y: top, bottom }))];
}
