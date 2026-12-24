import { bytesOfText, find, isSpace, latin, readDict, skipSpace, startsWith, valueEnd, type Dict } from './syntax.ts';

/** Finds the objects of a PDF without its index, one after the other from the start of the file. */

export interface PdfObject {
  id: number;
  generation: number;
  /** Null for an object that is no dictionary. */
  dict: Dict | null;
  text: string;
  data: Uint8Array | null;
  /** A part of the data is missing or cannot be read. */
  broken: boolean;
}

/** Packs data, and unpacks as much of it as possible. "whole" is false when the data ends too early or has a fault. */
export interface Flate { unpack: (data: Uint8Array) => { data: Uint8Array; whole: boolean }; pack: (data: Uint8Array) => Uint8Array }

const isFlate = (dict: Dict): boolean => /^\[?\s*\/(FlateDecode|Fl)\s*\]?$/.test(dict.get('/Filter') ?? '');

/** "12 0 obj": the place of the first digit, and the place after the word. */
function header(bytes: Uint8Array, word: number): { id: number; generation: number; start: number } | null {
  const match = /(?:^|[^\d.])(\d{1,8})\s+(\d{1,5})\s+$/.exec(latin(bytes.subarray(Math.max(0, word - 24), word)));
  return match && Number(match[1]) > 0 ? { id: Number(match[1]), generation: Number(match[2]), start: word - match[0].length } : null;
}

/** The data after the word "stream". The length in the file can be wrong. */
function readData(bytes: Uint8Array, from: number, dict: Dict): { data: Uint8Array; end: number; broken: boolean } {
  const start = from + (bytes[from] === 13 && bytes[from + 1] === 10 ? 2 : bytes[from] === 10 || bytes[from] === 13 ? 1 : 0);
  const length = /^\d+$/.test(dict.get('/Length') ?? '') ? Number(dict.get('/Length')) : -1;
  if (length >= 0 && startsWith(bytes, skipSpace(bytes, start + length), 'endstream')) return { data: bytes.subarray(start, start + length), end: start + length, broken: false };
  const end = find(bytes, 'endstream', start);
  if (end < 0) return { data: bytes.subarray(start), end: bytes.length, broken: true };
  const line = bytes[end - 1] === 10 ? (bytes[end - 2] === 13 ? 2 : 1) : bytes[end - 1] === 13 ? 1 : 0;
  return { data: bytes.subarray(start, end - line), end, broken: false };
}

/** The objects inside a compressed group. */
function groupMembers(dict: Dict, data: Uint8Array): PdfObject[] {
  const [count, first] = [Number(dict.get('/N')), Number(dict.get('/First'))];
  if (!Number.isInteger(count) || !Number.isInteger(first)) return [];
  const numbers = latin(data.subarray(0, first)).trim().split(/\s+/).map(Number);
  return Array.from({ length: count }, (_, i) => [numbers[2 * i], numbers[2 * i + 1]]).flatMap(([id, offset]) => {
    if (!id || offset === undefined) return [];
    const start = first + offset;
    const end = start < data.length ? valueEnd(data, start) : -1;
    if (end < 0) return [];
    const own = data.subarray(start, end);
    return [{ id, generation: 0, dict: readDict(own), text: latin(own).trim(), data: null, broken: false }];
  });
}

export interface Scan {
  /** The last version of each object. */
  objects: Map<number, PdfObject>;
  /** The entries of all trailers, the last one first. */
  trailer: Dict;
  /** The file ends inside an object, or without its end mark. */
  cut: boolean;
}

export function scanObjects(bytes: Uint8Array, { unpack }: Flate): Scan {
  const objects = new Map<number, PdfObject>();
  const trailer: Dict = new Map();
  let cut = find(bytes, '%%EOF', Math.max(0, bytes.length - 2048)) < 0;
  const addTrailer = (dict: Dict | null) => { for (const [key, value] of dict ?? []) trailer.set(key, value); };
  let at = 0;
  let mark = 0;
  for (;;) {
    const word = find(bytes, 'obj', at);
    if (mark >= 0 && mark <= at) mark = find(bytes, 'trailer', at);
    if (mark >= 0 && (word < 0 || mark < word)) {
      const end = valueEnd(bytes, mark + 7);
      if (end > 0) addTrailer(readDict(bytes.subarray(mark + 7, end)));
      at = Math.max(mark + 7, end);
      continue;
    }
    if (word < 0) break;
    at = word + 3;
    const head = isSpace(bytes[word - 1]) ? header(bytes, word) : null;
    if (!head) continue;
    const start = skipSpace(bytes, at);
    const end = valueEnd(bytes, start);
    if (end < 0) {
      cut = true;
      continue;
    }
    const own = bytes.subarray(start, end);
    const object: PdfObject = { id: head.id, generation: head.generation, dict: readDict(own), text: latin(own).trim(), data: null, broken: false };
    at = end;
    const next = skipSpace(bytes, end);
    if (object.dict && startsWith(bytes, next, 'stream')) {
      const found = readData(bytes, next + 6, object.dict);
      at = found.end;
      cut ||= found.broken;
      Object.assign(object, { data: found.data, broken: found.broken });
      const type = object.dict.get('/Type');
      if (type === '/XRef') addTrailer(object.dict);
      if (type === '/ObjStm') {
        const data = isFlate(object.dict) ? unpack(found.data).data : object.dict.has('/Filter') ? new Uint8Array(0) : found.data;
        for (const member of groupMembers(object.dict, data)) objects.set(member.id, member);
      }
      if (type === '/XRef' || type === '/ObjStm') continue;
    }
    objects.set(object.id, object);
  }
  return { objects, trailer, cut };
}

/** Compressed data with a fault gets a new form that ends at the fault. Data of other kinds stays as it is. */
export function mend(object: PdfObject, { unpack, pack }: Flate): PdfObject {
  if (!object.data || !object.dict || !isFlate(object.dict)) return object;
  const { data, whole } = unpack(object.data);
  return whole ? object : { ...object, data: pack(data), broken: true };
}

/** Page contents that end in the middle of a command lose that last line. */
export function endAtLine(object: PdfObject, { unpack, pack }: Flate): PdfObject {
  if (!object.data || !object.broken || !object.dict || (object.dict.has('/Filter') && !isFlate(object.dict))) return object;
  const packed = isFlate(object.dict);
  const data = packed ? unpack(object.data).data : object.data;
  const short = data.subarray(0, Math.max(data.lastIndexOf(10), data.lastIndexOf(13)) + 1);
  return { ...object, data: packed ? pack(short) : short };
}

export function objectBytes(object: PdfObject, dict: string): Uint8Array[] {
  const open = `${object.id} ${object.generation} obj\n${dict}\n`;
  return object.data ? [bytesOfText(`${open}stream\n`), object.data, bytesOfText('\nendstream\nendobj\n')] : [bytesOfText(`${open}endobj\n`)];
}
