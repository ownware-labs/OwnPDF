import { eachCommand, type Operand } from '../content/commands.ts';

/** Reads a map from the numbers in a text to characters of a font, or to letters. */
export interface CodeMap {
  /** Cuts a text into the bytes of its numbers. */
  cut: (text: string) => string[];
  /** The numbers of a text. */
  codes: (text: string) => number[];
  /** The character number, or null when the map has none. */
  character: (code: number) => number | null;
  letters: (code: number) => string | null;
  /** All numbers that have letters. */
  written: () => number[];
  /** The map needs a second map that is not in the file. */
  incomplete: boolean;
}

/** No font has more signs. A damaged map can name more. */
const MOST_IN_RANGE = 65_536;
export const numberOf = (text: string): number => Array.from(text).reduce((sum, letter) => sum * 256 + letter.charCodeAt(0), 0);
const wide = (text: string): string => Array.from({ length: text.length >> 1 }, (_, i) => String.fromCharCode((text.charCodeAt(i * 2) << 8) | text.charCodeAt(i * 2 + 1))).join('');
const next = (text: string, by: number): string => (by === 0 || !text ? text : text.slice(0, -1) + String.fromCharCode(text.charCodeAt(text.length - 1) + by));
const text = (operand: Operand | undefined): string => (typeof operand === 'object' && operand !== null && 'bytes' in operand ? operand.bytes : '');

/** Every two bytes are one number, which is also the number of the character. */
export const PLAIN_MAP: CodeMap = {
  cut: (bytes) => Array.from({ length: Math.ceil(bytes.length / 2) }, (_, i) => bytes.slice(i * 2, i * 2 + 2)),
  codes: (bytes) => Array.from({ length: Math.ceil(bytes.length / 2) }, (_, i) => (bytes.charCodeAt(i * 2) << 8) | (bytes.charCodeAt(i * 2 + 1) || 0)),
  written: () => [], character: (code) => code, letters: () => null, incomplete: false,
};

interface Entry { low: number; high: number }
/** Finds the last entry with a number. A Chinese font has tens of thousands of them, most with one number only. */
function finder<T extends Entry>(entries: T[]): (code: number) => T | undefined {
  const single = new Map(entries.flatMap((entry, i) => (entry.low === entry.high ? [[entry.low, i] as const] : [])));
  const ranges = entries.flatMap(({ low, high }, i) => (low === high ? [] : [{ low, high, i }]));
  return (code) => entries[Math.max(single.get(code) ?? -1, ranges.findLast(({ low, high }) => code >= low && code <= high)?.i ?? -1)];
}

export function readCodeMap(bytes: Uint8Array): CodeMap {
  const spaces: { size: number; low: string; high: string }[] = [];
  const characters: { low: number; high: number; first: number }[] = [];
  const letters: { low: number; high: number; to: string | string[] }[] = [];
  let incomplete = false;
  eachCommand(bytes, (command, operands) => {
    if (command === 'usecmap') incomplete = true;
    const step = command.endsWith('char') ? 2 : 3;
    const groups = Array.from({ length: Math.floor(operands.length / step) }, (_, i) => operands.slice(i * step, i * step + step));
    if (command === 'endcodespacerange') for (let i = 0; i + 1 < operands.length; i += 2) spaces.push({ size: text(operands[i]).length, low: text(operands[i]), high: text(operands[i + 1]) });
    if (command === 'endcidchar') for (const [code, cid] of groups) characters.push({ low: numberOf(text(code)), high: numberOf(text(code)), first: Number(cid) });
    if (command === 'endcidrange') for (const [low, high, cid] of groups) characters.push({ low: numberOf(text(low)), high: numberOf(text(high)), first: Number(cid) });
    if (command === 'endbfchar') for (const [code, to] of groups) letters.push({ low: numberOf(text(code)), high: numberOf(text(code)), to: wide(text(to)) });
    if (command === 'endbfrange') for (const [low, high, to] of groups) letters.push({ low: numberOf(text(low)), high: numberOf(text(high)), to: Array.isArray(to) ? to.map((part) => wide(text(part))) : wide(text(to)) });
  });
  const inside = (part: string, { size, low, high }: (typeof spaces)[number]): boolean => part.length === size && Array.from(part).every((letter, i) => letter >= low[i]! && letter <= high[i]!);
  const shortest = Math.min(2, ...spaces.map(({ size }) => size));
  const cut = (whole: string): string[] => {
    const out: string[] = [];
    for (let at = 0; at < whole.length;) {
      const size = [1, 2, 3, 4].find((length) => spaces.some((space) => inside(whole.slice(at, at + length), space))) ?? shortest;
      out.push(whole.slice(at, at + size));
      at += size;
    }
    return out;
  };
  const [characterAt, lettersAt] = [finder(characters), finder(letters)];
  return {
    incomplete, cut,
    codes: (whole) => cut(whole).map(numberOf),
    written: () => letters.flatMap(({ low, high }) => Array.from({ length: Math.min(high - low + 1, MOST_IN_RANGE) }, (_, i) => low + i)),
    character(code) {
      const found = characterAt(code);
      return found ? found.first + code - found.low : null;
    },
    letters(code) {
      const found = lettersAt(code);
      return !found ? null : typeof found.to === 'string' ? next(found.to, code - found.low) : (found.to[code - found.low] ?? null);
    },
  };
}
