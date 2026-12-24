import { ENCODINGS, LATIN_NAMES } from './names.ts';
import { Bytes, type FontProgram } from './program.ts';

/** Reads a font in the compact PostScript format: names, numbers and widths of its signs. The shapes are not needed. */

export interface Index { count: number; end: number; item: (i: number) => Uint8Array }
type Dict = Map<number, number[]>;

const [CHARSET, ENCODING, SUBROUTINES, WIDTH] = [15, 16, 19, 20];
export const [SIGNS, PRIVATE, NEAR_WIDTH] = [17, 18, 21];
const [MATRIX, ROS, PARTS, PART_OF] = [1207, 1230, 1236, 1237];
const LARGEST_DEPTH = 10;

export function readIndex(font: Bytes, at: number): Index {
  const count = font.u16(at);
  if (count === 0) return { count, end: at + 2, item: () => new Uint8Array() };
  const size = font.u8(at + 2);
  const offset = (i: number): number => font.number(at + 3 + i * size, size);
  const base = at + 2 + (count + 1) * size;
  return { count, end: base + offset(count), item: (i) => font.data.subarray(base + offset(i), base + offset(i + 1)) };
}

const NIBBLES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', 'E', 'E-', '', '-', ''];

export function readDict(data: Uint8Array): Dict {
  const [bytes, out] = [new Bytes(data), new Map() as Dict];
  let numbers: number[] = [];
  for (let at = 0; at < data.length;) {
    const byte = bytes.u8(at);
    if (byte <= 21) {
      const key = byte === 12 ? 1200 + bytes.u8(at + 1) : byte;
      out.set(key, numbers);
      numbers = [];
      at += byte === 12 ? 2 : 1;
    } else if (byte === 30) {
      let text = '';
      for (at += 1; ; at += 1) {
        const pair = bytes.u8(at);
        text += NIBBLES[pair >> 4]! + ((pair >> 4) === 15 ? '' : NIBBLES[pair & 15]!);
        if ((pair >> 4) === 15 || (pair & 15) === 15) break;
      }
      numbers.push(Number(text));
      at += 1;
    } else {
      const [value, size] = byte === 28 ? [bytes.i16(at + 1), 3] : byte === 29 ? [bytes.u32(at + 1) | 0, 5] : byte < 247 ? [byte - 139, 1] : byte < 251 ? [(byte - 247) * 256 + bytes.u8(at + 1) + 108, 2] : [-(byte - 251) * 256 - bytes.u8(at + 1) - 108, 2];
      numbers.push(value);
      at += size;
    }
  }
  return out;
}

/** The shared parts that belong to one list of settings. */
export function subroutines(font: Bytes, at: number, settings: Dict): Index {
  const offset = settings.get(SUBROUTINES)?.[0];
  return offset ? readIndex(font, at + offset) : readIndex(new Bytes(new Uint8Array(2)), 0);
}

const bias = (count: number): number => (count < 1240 ? 107 : count < 33_900 ? 1131 : 32_768);
/** The first command that takes the numbers away. An extra number before it is the width. */
const TAKES: Record<number, (count: number) => boolean> = {
  1: (count) => count % 2 === 1, 3: (count) => count % 2 === 1, 18: (count) => count % 2 === 1, 23: (count) => count % 2 === 1, 19: (count) => count % 2 === 1, 20: (count) => count % 2 === 1,
  21: (count) => count > 2, 22: (count) => count > 1, 4: (count) => count > 1, 14: (count) => count === 1 || count === 5,
};

/** The number before the first command. "none": the sign has the usual width. Null: the commands are too unusual. */
export function extraNumber(shape: Uint8Array, own: Index, shared: Index): number | 'none' | null {
  const numbers: number[] = [];
  const run = (data: Uint8Array, depth: number): number | 'none' | null | undefined => {
    const bytes = new Bytes(data);
    for (let at = 0; at < data.length;) {
      const byte = bytes.u8(at);
      if (byte === 28) { numbers.push(bytes.i16(at + 1)); at += 3; continue; }
      if (byte === 255) { numbers.push((bytes.u32(at + 1) | 0) / 65536); at += 5; continue; }
      if (byte >= 251) { numbers.push(-(byte - 251) * 256 - bytes.u8(at + 1) - 108); at += 2; continue; }
      if (byte >= 247) { numbers.push((byte - 247) * 256 + bytes.u8(at + 1) + 108); at += 2; continue; }
      if (byte >= 32) { numbers.push(byte - 139); at += 1; continue; }
      if (byte === 10 || byte === 29) {
        const list = byte === 10 ? own : shared;
        const number = (numbers.pop() ?? -1e9) + bias(list.count);
        if (number < 0 || number >= list.count || depth > LARGEST_DEPTH) return null;
        const inner = run(list.item(number), depth + 1);
        if (inner !== undefined) return inner;
        at += 1;
        continue;
      }
      if (byte === 11) return undefined;
      const takes = TAKES[byte];
      return takes ? (takes(numbers.length) ? numbers[0]! : 'none') : null;
    }
    return undefined;
  };
  return run(shape, 0) ?? null;
}

function readCharset(font: Bytes, at: number, signs: number): number[] {
  if (at <= 2) return Array.from({ length: signs }, (_, i) => (at === 0 ? i : i === 0 ? 0 : 1000 + i));
  const [format, out] = [font.u8(at), [0]];
  for (let next = at + 1; out.length < signs;) {
    const first = font.u16(next);
    const more = format === 0 ? 0 : format === 1 ? font.u8(next + 2) : font.u16(next + 2);
    for (let i = 0; i <= more && out.length < signs; i += 1) out.push(first + i);
    next += 2 + format;
  }
  return out;
}

/** The font's own order of numbers, as signs. */
function readEncoding(font: Bytes, at: number, numberOf: (id: number) => number | undefined): Map<number, number> {
  const out = new Map<number, number>();
  const format = font.u8(at);
  const count = font.u8(at + 1);
  let next = at + 2;
  if ((format & 127) === 0) for (let i = 0; i < count; i += 1) out.set(font.u8(next + i), i + 1);
  else for (let i = 0, sign = 1; i < count; i += 1) for (let j = 0; j <= font.u8(next + i * 2 + 1); j += 1) out.set(font.u8(next + i * 2) + j, sign++);
  next += count * ((format & 127) === 0 ? 1 : 2);
  if (format & 128) {
    for (let i = 0; i < font.u8(next); i += 1) {
      const sign = numberOf(font.u16(next + 2 + i * 3));
      if (sign !== undefined) out.set(font.u8(next + 1 + i * 3), sign);
    }
  }
  return out;
}

export function readCff(data: Uint8Array): FontProgram {
  const font = new Bytes(data);
  const tops = readIndex(font, readIndex(font, font.u8(2)).end);
  const texts = readIndex(font, tops.end);
  const shared = readIndex(font, texts.end);
  const top = readDict(tops.item(0));
  const shapes = readIndex(font, top.get(SIGNS)![0]!);
  const ids = readCharset(font, top.get(CHARSET)?.[0] ?? 0, shapes.count);
  const signOf = new Map(ids.map((id, sign) => [id, sign]));
  const part = (dict: Dict) => {
    const [size, at] = dict.get(PRIVATE) ?? [0, 0];
    const own = readDict(data.subarray(at!, at! + size!));
    return { usual: own.get(WIDTH)?.[0] ?? 0, near: own.get(NEAR_WIDTH)?.[0] ?? 0, own: subroutines(font, at!, own), scale: dict.get(MATRIX)?.[0] ?? null };
  };
  const isLarge = top.has(ROS);
  const list = isLarge ? readIndex(font, top.get(PARTS)![0]!) : null;
  const parts = list ? Array.from({ length: list.count }, (_, i) => part(readDict(list.item(i)))) : [part(top)];
  const partOf = isLarge ? readParts(font, top.get(PART_OF)![0]!) : () => 0;
  const whole = top.get(MATRIX)?.[0] ?? null;
  const width = (sign: number): number | null => {
    const from = parts[partOf(sign)];
    if (!from || sign >= shapes.count) return null;
    const extra = extraNumber(shapes.item(sign), from.own, shared);
    const scale = isLarge ? (from.scale ?? (whole === null ? 0.001 : 1)) * (whole ?? 1) : (whole ?? 0.001);
    return extra === null ? null : (extra === 'none' ? from.usual : from.near + extra) * scale * 1000;
  };
  if (isLarge) return { signs: shapes.count, width, character: (cid) => signOf.get(cid) ?? null };
  const names = new Map(ids.map((id, sign) => [id < 391 ? (LATIN_NAMES[id] ?? `#${id}`) : String.fromCharCode(...texts.item(id - 391)), sign]));
  const at = top.get(ENCODING)?.[0] ?? 0;
  const order = at > 1 ? readEncoding(font, at, (id) => signOf.get(id)) : null;
  const named = (name: string): number | null => names.get(name) ?? null;
  const usual = (code: number): number | null => named(ENCODINGS['/StandardEncoding'][code] ?? '');
  return { signs: shapes.count, width, named, own: order ? (code) => order.get(code) ?? null : at === 0 ? usual : () => null, character: (cid) => (cid < shapes.count ? cid : null) };
}

function readParts(font: Bytes, at: number): (sign: number) => number {
  if (font.u8(at) === 0) return (sign) => font.u8(at + 1 + sign);
  const count = font.u16(at + 1);
  return (sign) => {
    let low = 0;
    for (let high = count - 1; low < high;) {
      const middle = (low + high + 1) >> 1;
      if (font.u16(at + 3 + middle * 3) <= sign) low = middle;
      else high = middle - 1;
    }
    return font.u8(at + 5 + low * 3);
  };
}
