import { eachCommand, type Operand } from '../content/commands.ts';
import { find, latin } from '../repair/syntax.ts';
import { ENCODINGS } from './names.ts';
import type { FontProgram } from './program.ts';

/** Reads a font in the first PostScript format. Its second half is hidden by a simple cipher with a public key. */

const [FILE_KEY, SHAPE_KEY] = [55_665, 4330];

function open(data: Uint8Array, key: number, skip: number): Uint8Array {
  const out = new Uint8Array(data.length);
  let state = key;
  for (const [i, byte] of data.entries()) {
    out[i] = byte ^ (state >> 8);
    state = ((byte + state) * 52_845 + 22_719) & 0xffff;
  }
  return out.subarray(skip);
}

/** The hidden half can be stored as bytes or as text with two digits for each byte. */
function hiddenHalf(data: Uint8Array): Uint8Array {
  let at = find(data, 'eexec', 0) + 5;
  while (data[at] === 32 || data[at] === 10 || data[at] === 13 || data[at] === 9) at += 1;
  const rest = data.subarray(at);
  if (!/^[\da-f\s]{8}/i.test(latin(rest.subarray(0, 8)))) return open(rest, FILE_KEY, 4);
  const digits = latin(rest).replace(/[^\da-f]/gi, '');
  return open(Uint8Array.from({ length: digits.length >> 1 }, (_, i) => parseInt(digits.slice(i * 2, i * 2 + 2), 16)), FILE_KEY, 4);
}

/** A shape starts with its width. */
function widthOf(shape: Uint8Array): number | null {
  const numbers: number[] = [];
  for (let at = 0; at < shape.length; at += 1) {
    const byte = shape[at]!;
    if (byte >= 32 && byte < 247) numbers.push(byte - 139);
    else if (byte >= 247 && byte < 251) numbers.push((byte - 247) * 256 + shape[++at]! + 108);
    else if (byte >= 251 && byte < 255) numbers.push(-(byte - 251) * 256 - shape[++at]! - 108);
    else if (byte === 255) numbers.push(((shape[++at]! << 24) | (shape[++at]! << 16) | (shape[++at]! << 8) | shape[++at]!));
    else if (byte === 13) return numbers[1] ?? null;
    else if (byte === 12 && shape[at + 1] === 7) return numbers[2] ?? null;
    else if (byte === 12 && shape[at + 1] === 12) {
      const [a, b] = numbers.splice(-2);
      numbers.push(a! / b!);
      at += 1;
    } else return null;
  }
  return null;
}

function ownOrder(head: Uint8Array): (string | null)[] {
  const text = latin(head);
  if (/\/Encoding\s+StandardEncoding/.test(text)) return ENCODINGS['/StandardEncoding'];
  const out: (string | null)[] = Array.from({ length: 256 }, () => null);
  for (const [, code, name] of text.matchAll(/dup\s+(\d+)\s*\/(\S+)\s+put/g)) out[Number(code)] = name!;
  return out;
}

export function readType1(data: Uint8Array): FontProgram {
  // Files for Windows put six bytes before each part.
  const parts: number[] = [];
  if (data[0] === 128) for (let at = 0; data[at] === 128 && data[at + 1]! < 3; at += 6 + parts.at(-1)!) parts.push(data[at + 2]! | (data[at + 3]! << 8) | (data[at + 4]! << 16));
  let from = 0;
  const plain = parts.length ? Uint8Array.from(parts.flatMap((size) => [...data.subarray((from += 6), (from += size))])) : data;
  const head = plain.subarray(0, Math.max(0, find(plain, 'eexec', 0)));
  const hidden = hiddenHalf(plain);
  const skip = Number(/\/lenIV\s+(\d+)/.exec(latin(hidden.subarray(0, 4000)))?.[1] ?? 4);
  const shapes: { name: string; shape: Uint8Array }[] = [];
  const start = find(hidden, '/CharStrings', 0);
  for (let at = start < 0 ? -1 : hidden.indexOf(47, start + 1); at >= 0; at = hidden.indexOf(47, at)) {
    const match = /^\/(\S+)\s+(\d+)\s+\S+ /.exec(latin(hidden.subarray(at, at + 200)));
    if (!match) { at += 1; continue; }
    const begin = at + match[0].length;
    shapes.push({ name: match[1]!, shape: hidden.subarray(begin, begin + Number(match[2])) });
    at = begin + Number(match[2]);
  }
  const signs = new Map(shapes.map(({ name }, i) => [name, i]));
  const order = ownOrder(head);
  let scale = 1;
  eachCommand(head, (_, operands: Operand[]) => {
    const at = operands.indexOf('/FontMatrix');
    const matrix = at < 0 ? null : operands[at + 1];
    if (Array.isArray(matrix) && typeof matrix[0] === 'number') scale = matrix[0] * 1000;
  });
  const named = (name: string): number | null => signs.get(name) ?? null;
  return {
    signs: shapes.length, named, own: (code) => named(order[code] ?? ''),
    width: (sign) => {
      const width = shapes[sign] ? widthOf(open(shapes[sign].shape, SHAPE_KEY, skip)) : null;
      return width === null ? null : width * scale;
    },
  };
}
