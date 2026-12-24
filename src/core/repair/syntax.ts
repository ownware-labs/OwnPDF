/** Reads the text form of PDF objects. It works on bytes, because a damaged file can hold anything. */

const code = (letter: string): number => letter.charCodeAt(0);
const [LESS, MORE, OPEN, CLOSE, LEFT, RIGHT, BACKSLASH, PERCENT, SLASH] = ['<', '>', '[', ']', '(', ')', '\\', '%', '/'].map(code) as [number, number, number, number, number, number, number, number, number];

export const isSpace = (byte: number | undefined): boolean => byte === 32 || byte === 10 || byte === 13 || byte === 9 || byte === 12 || byte === 0;
const ends = (byte: number): boolean => isSpace(byte) || [LESS, MORE, OPEN, CLOSE, LEFT, RIGHT, PERCENT, SLASH].includes(byte);

export const latin = (bytes: Uint8Array): string => {
  let text = '';
  for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return text;
};
export const bytesOfText = (text: string): Uint8Array => Uint8Array.from(text, (letter) => letter.charCodeAt(0));

export function startsWith(bytes: Uint8Array, at: number, word: string): boolean {
  for (let i = 0; i < word.length; i += 1) if (bytes[at + i] !== word.charCodeAt(i)) return false;
  return true;
}

export function find(bytes: Uint8Array, word: string, from: number): number {
  const first = word.charCodeAt(0);
  for (let at = bytes.indexOf(first, from); at >= 0; at = bytes.indexOf(first, at + 1)) if (startsWith(bytes, at, word)) return at;
  return -1;
}

export function skipSpace(bytes: Uint8Array, from: number): number {
  let at = from;
  while (at < bytes.length) {
    if (isSpace(bytes[at])) at += 1;
    else if (bytes[at] === PERCENT) while (at < bytes.length && bytes[at] !== 10 && bytes[at] !== 13) at += 1;
    else break;
  }
  return at;
}

function textEnd(bytes: Uint8Array, from: number): number {
  let depth = 0;
  for (let at = from; at < bytes.length; at += 1) {
    if (bytes[at] === BACKSLASH) at += 1;
    else if (bytes[at] === LEFT) depth += 1;
    else if (bytes[at] === RIGHT && (depth -= 1) === 0) return at + 1;
  }
  return -1;
}

/** The place after one part: a name, a number, a text, or one bracket. Minus one means that the file ends in the middle. */
function partEnd(bytes: Uint8Array, at: number): number {
  const byte = bytes[at]!;
  if (byte === LEFT) return textEnd(bytes, at);
  if (byte === LESS && bytes[at + 1] !== LESS) return bytes.indexOf(MORE, at) + 1 || -1;
  if ((byte === LESS || byte === MORE) && bytes[at + 1] === byte) return at + 2;
  if (byte === OPEN || byte === CLOSE || byte === MORE || byte === RIGHT) return at + 1;
  let end = at + 1;
  while (end < bytes.length && !ends(bytes[end]!)) end += 1;
  return end;
}

/** The place after one whole value. "5 0 R" counts as one value. */
export function valueEnd(bytes: Uint8Array, from: number): number {
  let depth = 0;
  let at = from;
  do {
    at = skipSpace(bytes, at);
    if (at >= bytes.length) return -1;
    const [byte, twin] = [bytes[at]!, bytes[at + 1]];
    if (byte === OPEN || (byte === LESS && twin === LESS)) depth += 1;
    else if (byte === CLOSE || (byte === MORE && twin === MORE)) depth -= 1;
    at = partEnd(bytes, at);
    if (at < 0) return -1;
  } while (depth > 0);
  const reference = /^\s+\d+\s+R(?![A-Za-z])/.exec(latin(bytes.subarray(at, at + 16)));
  return reference && /^\s*\d+$/.test(latin(bytes.subarray(from, at))) ? at + reference[0].length : at;
}

export type Dict = Map<string, string>;

/** The entries of a dictionary, each value as its own text. Null when it is none. */
export function readDict(bytes: Uint8Array): Dict | null {
  let at = skipSpace(bytes, 0);
  if (!startsWith(bytes, at, '<<')) return null;
  at += 2;
  const dict: Dict = new Map();
  for (;;) {
    at = skipSpace(bytes, at);
    if (at >= bytes.length || startsWith(bytes, at, '>>')) return dict;
    const keyEnd = partEnd(bytes, at);
    if (keyEnd < 0) return dict;
    if (bytes[at] !== SLASH) {
      at = keyEnd;
      continue;
    }
    const key = latin(bytes.subarray(at, keyEnd));
    const end = valueEnd(bytes, keyEnd);
    if (end < 0) return dict;
    dict.set(key, latin(bytes.subarray(keyEnd, end)).trim());
    at = end;
  }
}

export const writeDict = (dict: Dict): string => `<<${[...dict].map(([key, value]) => `${key} ${value}`).join('\n')}>>`;

/** The numbers of the objects that a value names. */
export const references = (value: string | undefined): number[] => [...(value ?? '').matchAll(/(\d+)\s+\d+\s+R(?![A-Za-z])/g)].map((match) => Number(match[1]));
