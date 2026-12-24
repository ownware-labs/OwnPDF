/** Rules for choosing a font for each letter. A font is known here only by the letters that it has. */

const isChinese = (code: number): boolean => code >= 0x2e80;
/** Scripts from right to left, and scripts whose letters change their form, need more than a font. The wide font may not write them. */
export const isWideLetter = (code: number): boolean => code < 0x0590 || (code >= 0x1e00 && code < 0x2e80);

const codes = (text: string): number[] => Array.from(text, (letter) => letter.codePointAt(0)!);

/** One line in two designs looks broken. So one letter that the first font does not have moves all western letters of the line to the wide font. */
export const needsWideFont = (line: string, first: ReadonlySet<number>): boolean => codes(line).some((code) => !isChinese(code) && isWideLetter(code) && !first.has(code));

/** The first letter that a font does not have, or null. Spaces do not count. */
export function missingLetter(text: string, letters: ReadonlySet<number>): string | null {
  const code = codes(text).find((entry) => !letters.has(entry) && String.fromCodePoint(entry).trim() !== '');
  return code === undefined ? null : String.fromCodePoint(code);
}
