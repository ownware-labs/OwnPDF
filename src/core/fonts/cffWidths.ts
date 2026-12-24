import { NEAR_WIDTH, PRIVATE, SIGNS, extraNumber, readCff, readDict, readIndex, subroutines } from './cff.ts';
import { Bytes } from './program.ts';

const sizeOf = (byte: number): number => (byte === 28 ? 3 : byte === 29 || byte === 255 ? 5 : byte === 30 ? 0 : byte >= 247 ? 2 : 1);
const short = (value: number): number[] => [28, (value >> 8) & 255, value & 255];

/** The same settings with another place for the shapes. The list keeps its length: a short number grows into the room of the version entry, which no reader needs. */
function withPlace(top: Uint8Array, offset: number): Uint8Array | null {
  const place = placeOfShapes(top);
  if (place === null) return null;
  const long = [29, offset >>> 24, (offset >>> 16) & 255, (offset >>> 8) & 255, offset & 255];
  const size = sizeOf(top[place]!);
  const [before, after] = [top.subarray(0, place), top.subarray(place + size)];
  if (size === 3 && offset < 32_768) return Uint8Array.from([...before, ...short(offset), ...after]);
  if (size === 5) return Uint8Array.from([...before, ...long, ...after]);
  const version = sizeOf(top[0]!) + 1;
  return size === 2 && version === 3 && top[2] === 0 ? Uint8Array.from([...before.subarray(3), ...long, ...after]) : null;
}

/** The place of the number that leads to the shapes, in the first list of settings. */
function placeOfShapes(top: Uint8Array): number | null {
  let last = -1;
  for (let at = 0; at < top.length;) {
    const byte = top[at]!;
    if (byte > 21) {
      if (byte === 30) while ((top[(at += 1)]! & 15) !== 15);
      last = at;
      at += sizeOf(byte) || 1;
    } else if (byte === SIGNS) return last;
    else at += byte === 12 ? 2 : 1;
  }
  return null;
}

/** Gives some signs of a small PostScript font another width. The changed shapes go to the end of the file. Null: this font does not allow it. */
export function withWidths(data: Uint8Array, widths: Record<string, number>): Uint8Array<ArrayBuffer> | null {
  const font = new Bytes(data);
  const names = readIndex(font, font.u8(2));
  const tops = readIndex(font, names.end);
  const top = tops.item(0);
  const settings = readDict(top);
  const shapes = readIndex(font, settings.get(SIGNS)![0]!);
  const [size, at] = settings.get(PRIVATE)!;
  const own = readDict(data.subarray(at!, at! + size!));
  const { named } = readCff(data);
  const wanted = new Map(Object.entries(widths).map(([name, width]) => [named!(name), width - (own.get(NEAR_WIDTH)?.[0] ?? 0)]));
  const shared = readIndex(font, readIndex(font, tops.end).end);
  const inner = subroutines(font, at!, own);
  const next = Array.from({ length: shapes.count }, (_, sign) => {
    const [shape, number] = [shapes.item(sign), wanted.get(sign)];
    if (number === undefined) return shape;
    const extra = extraNumber(shape, inner, shared);
    // The width stands before all other numbers. A sign of the usual width has none, so it gets one.
    if (extra === 'none') return Uint8Array.from([...short(number), ...shape]);
    const first = sizeOf(shape[0]!);
    // A number before a call is the number of the call. Then the width is inside the shared part, which other signs use too.
    return extra === null || shape[first] === 10 || shape[first] === 29 ? shape : Uint8Array.from([...short(number), ...shape.subarray(first)]);
  });
  const moved = withPlace(top, data.length);
  if (!moved) return null;
  const index = [(shapes.count >> 8) & 255, shapes.count & 255, 4];
  let offset = 1;
  for (const length of [0, ...next.map((shape) => shape.length)]) {
    offset += length;
    index.push((offset >>> 24) & 255, (offset >>> 16) & 255, (offset >>> 8) & 255, offset & 255);
  }
  const out = new Uint8Array(data.length + index.length + offset - 1);
  out.set(data);
  out.set(moved, top.byteOffset - data.byteOffset);
  out.set(index, data.length);
  let to = data.length + index.length;
  for (const shape of next) {
    out.set(shape, to);
    to += shape.length;
  }
  return out;
}
