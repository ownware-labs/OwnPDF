import { Problem } from '../errors.ts';

/** The binary form of certificates and signatures (DER). Each part has a tag, a length and its content. */

export const TAG = { number: 0x02, bits: 0x03, octets: 0x04, nothing: 0x05, id: 0x06, text: 0x0c, sequence: 0x30, set: 0x31 } as const;

export function join(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function der(tag: number, ...content: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const { length } = join(...content);
  const digits: number[] = [];
  for (let left = length; left > 0; left = Math.floor(left / 256)) digits.unshift(left % 256);
  return join(new Uint8Array(length < 128 ? [tag, length] : [tag, 0x80 + digits.length, ...digits]), ...content);
}

export const sequence = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => der(TAG.sequence, ...parts);
export const octets = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => der(TAG.octets, bytes);

/** The order of two parts by their bytes. */
export function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const i = a.findIndex((byte, at) => byte !== b[at]);
  return i < 0 ? a.length - b.length : a[i]! - (b[i] ?? -1);
}
/** The parts of a set stand in the order of their bytes, so that every program gets the same set. */
export const setOf = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => der(TAG.set, ...[...parts].sort(compareBytes));

/** A number without a sign. */
export function whole(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const first = bytes.findIndex((byte) => byte !== 0);
  const digits = first < 0 ? new Uint8Array(1) : bytes.subarray(first);
  return digits[0]! >= 0x80 ? der(TAG.number, new Uint8Array(1), digits) : der(TAG.number, digits);
}

/** A name in numbers, such as "1.2.840.113549.1.7.2". */
export function id(text: string): Uint8Array<ArrayBuffer> {
  const [first = 0, second = 0, ...rest] = text.split('.').map(Number);
  const bytes = [first * 40 + second, ...rest].flatMap((value) => {
    const digits = [value % 128];
    for (let left = Math.floor(value / 128); left > 0; left = Math.floor(left / 128)) digits.unshift((left % 128) + 128);
    return digits;
  });
  return der(TAG.id, new Uint8Array(bytes));
}

/** "raw" is the part with its tag and length. */
export interface Part { tag: number; raw: Uint8Array; body: Uint8Array }

export function partAt(bytes: Uint8Array, at = 0): Part {
  const [tag, short] = [bytes[at], bytes[at + 1]];
  if (tag === undefined || short === undefined || short === 0x80 || short > 0x84) throw new Problem('certificate-broken');
  const digits = short < 0x80 ? 0 : short - 0x80;
  const length = digits ? bytes.subarray(at + 2, at + 2 + digits).reduce((sum, digit) => sum * 256 + digit, 0) : short;
  const from = at + 2 + digits;
  if (from + length > bytes.length) throw new Problem('certificate-broken');
  return { tag, raw: bytes.subarray(at, from + length), body: bytes.subarray(from, from + length) };
}

export function partsOf(body: Uint8Array): Part[] {
  const out: Part[] = [];
  for (let at = 0; at < body.length;) {
    const part = partAt(body, at);
    out.push(part);
    at += part.raw.length;
  }
  return out;
}

export function idText(body: Uint8Array): string {
  const numbers: number[] = [];
  let value = 0;
  for (const byte of body) {
    value = value * 128 + (byte % 128);
    if (byte >= 128) continue;
    numbers.push(value);
    value = 0;
  }
  const [first = 0, ...rest] = numbers;
  const top = Math.min(2, Math.floor(first / 40));
  return [top, first - top * 40, ...rest].join('.');
}
