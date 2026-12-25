import type { Dict, Value } from '../archive/objects.ts';
import { join } from './der.ts';

/** Adds objects at the end of a PDF. The old bytes stay as they are, so signatures that the file already has stay valid. */

const latin = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const read = (bytes: Uint8Array): string => Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
const hex = (value: number, digits: number): string => value.toString(16).padStart(digits, '0');

function nameText(name: string): string {
  if (name.startsWith('n:')) return name.slice(2);
  return `/${Array.from(new TextEncoder().encode(name.slice(1)), (byte) => (byte > 32 && byte < 127 && !'#()<>[]{}/%'.includes(String.fromCharCode(byte)) ? String.fromCharCode(byte) : `#${hex(byte, 2)}`)).join('')}`;
}

function numberText(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(6).replace(/\.?0+$/, '');
}

function stringText(value: string): string {
  if (value.startsWith('b:')) return `<${value.slice(2)}>`;
  if (value.startsWith('/') || value.startsWith('n:')) return nameText(value);
  if (!value.startsWith('u:')) return value;
  const text = value.slice(2);
  if (/^[\x20-\x7e]*$/.test(text)) return `(${text.replace(/[\\()]/g, '\\$&')})`;
  return `<feff${Array.from({ length: text.length }, (_, i) => hex(text.charCodeAt(i), 4)).join('')}>`;
}

/** A value in the form of a PDF file. */
export function valueText(value: Value | undefined): string {
  if (typeof value === 'string') return stringText(value);
  if (typeof value === 'number') return numberText(value);
  if (Array.isArray(value)) return `[${value.map(valueText).join(' ')}]`;
  if (typeof value === 'object' && value !== null) return `<<${Object.entries(value).flatMap(([key, entry]) => (entry === undefined ? [] : [`${nameText(key)} ${valueText(entry)}`])).join(' ')}>>`;
  return String(value ?? null);
}

/** Where the newest index of a file is, and if it is a table or a stream. */
export interface Ending { at: number; packed: boolean }

/** Null: the file does not say it rightly, so nothing can be added to it. */
export function endingOf(bytes: Uint8Array): Ending | null {
  const at = Number(/^[\s\S]*startxref\s+(\d+)\s+%%EOF/.exec(read(bytes.subarray(-2048)))?.[1] ?? NaN);
  if (!(at > 0 && at < bytes.length) || read(bytes.subarray(0, 5)) !== '%PDF-') return null;
  const start = read(bytes.subarray(at, at + 40));
  if (/^xref\s/.test(start)) return { at, packed: false };
  return /^\d+\s+\d+\s+obj/.test(start) ? { at, packed: true } : null;
}

export interface NewObject { ref: string; dict: Value; data: Uint8Array | null }
/** "size" is one more than the highest number of an object. */
export interface Trailer { size: number; root: Value; info: Value; id: Value }

const RANGE = '[0 0000000000 0000000000 0000000000]';
/** The two values of the signature that are known only after everything else is written. */
export const openSignature = (room: number): Dict => ({ '/ByteRange': RANGE, '/Contents': `b:${'0'.repeat(room * 2)}` });

export interface Update {
  /** The bytes for the end of the file. */
  tail: Uint8Array<ArrayBuffer>;
  /** Where the signature stands inside "tail", with its angle brackets. */
  from: number; to: number;
}

function indexOf(objects: { number: number; generation: number; at: number }[], packed: boolean, trailer: Dict, own: { number: number; at: number }): Uint8Array {
  const all = [...objects, ...(packed ? [{ ...own, generation: 0 }] : [])].sort((a, b) => a.number - b.number);
  const groups: (typeof all)[] = [];
  for (const entry of all) {
    const last = groups.at(-1);
    if (last?.at(-1)?.number === entry.number - 1) last.push(entry);
    else groups.push([entry]);
  }
  if (!packed) {
    const rows = groups.map((group) => `${group[0]!.number} ${group.length}\n${group.map(({ at, generation }) => `${String(at).padStart(10, '0')} ${String(generation).padStart(5, '0')} n \n`).join('')}`);
    return latin(`xref\n${rows.join('')}trailer\n${valueText(trailer)}\n`);
  }
  const data = Uint8Array.from(all.flatMap(({ at, generation }) => [1, Math.floor(at / 0x1000000) % 256, (at >>> 16) % 256, (at >>> 8) % 256, at % 256, Math.floor(generation / 256), generation % 256]));
  const dict = valueText({ '/Type': '/XRef', '/W': [1, 4, 2], '/Index': groups.flatMap((group) => [group[0]!.number, group.length]), ...trailer, '/Size': own.number + 1, '/Length': data.length });
  return join(latin(`${own.number} 0 obj\n${dict}\nstream\n`), data, latin('\nendstream\nendobj\n'));
}

/** "length" is the size of the old file. "signature" is the object that "openSignature" is a part of. */
export function updateOf(length: number, ending: Ending, objects: NewObject[], trailer: Trailer, signature: string): Update {
  const parts = [latin('\n')];
  let at = length + 1;
  let range = { from: 0, to: 0, digits: 0 };
  const places = objects.map(({ ref, dict, data }) => {
    const [number = 0, generation = 0] = ref.split(' ').map(Number);
    const text = `${number} ${generation} obj\n${valueText(data ? { ...(dict as Dict), '/Length': data.length } : dict)}\n`;
    const bytes = data ? join(latin(`${text}stream\n`), data, latin('\nendstream\nendobj\n')) : latin(`${text}endobj\n`);
    if (ref === signature) {
      // A reason that somebody wrote can hold the same letters, but it stands before the free place.
      const from = text.lastIndexOf('/Contents <') + '/Contents '.length;
      range = { from: at + from, to: at + text.indexOf('>', from) + 1, digits: at + text.lastIndexOf(RANGE) };
    }
    const place = { number, generation, at };
    parts.push(bytes);
    at += bytes.length;
    return place;
  });
  const { size, root, info, id } = trailer;
  const index = indexOf(places, ending.packed, { '/Size': size, '/Root': root, ...(info !== null && { '/Info': info }), ...(id !== null && { '/ID': id }), '/Prev': ending.at }, { number: size, at });
  const tail = join(...parts, index, latin(`startxref\n${at}\n%%EOF\n`));
  const { from, to, digits } = range;
  tail.set(latin(`[0 ${from} ${to} ${length + tail.length - to}]`.padEnd(RANGE.length)), digits - length);
  return { tail, from: from - length, to: to - length };
}

/** Puts the signature into its free place. */
export function closeUpdate({ tail, from, to }: Update, signature: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = tail.slice();
  out.set(latin(Array.from(signature, (byte) => hex(byte, 2)).join('').padEnd(to - from - 2, '0')), from + 1);
  return out;
}
