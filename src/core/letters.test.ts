import { describe, expect, it } from 'vitest';
import { isWideLetter, missingLetter, needsWideFont } from './letters.ts';

const letters = (text: string) => new Set(Array.from(text, (letter) => letter.codePointAt(0)!));

describe('the font for a letter', () => {
  it('moves a whole line when one western letter is missing', () => {
    const first = letters('Lodz ó');
    expect(needsWideFont('Lodz', first)).toBe(false);
    expect(needsWideFont('Łódz', first)).toBe(true);
  });
  it('does not count Chinese letters, because they have their own font', () => expect(needsWideFont('Lo 合同', letters('Lo '))).toBe(false));
  it('keeps scripts away that need more than a font', () => expect(['é', 'Ж', 'ế', '€', 'א', 'ا', 'ก', 'अ'].map((letter) => isWideLetter(letter.codePointAt(0)!))).toEqual([true, true, true, true, false, false, false, false]));
  it('names the letter that is missing', () => {
    expect(missingLetter('a b', letters('ab'))).toBeNull();
    expect(missingLetter('a😀', letters('ab'))).toBe('😀');
  });
});
