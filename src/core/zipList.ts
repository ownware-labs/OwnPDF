import { decodeName } from './textFile.ts';

/** Reads the table at the end of a ZIP file. It says what is inside without opening anything. */

export interface ZipEntry { name: string; size: number; packedSize: number; method: number; locked: boolean; offset: number }

const u16 = (bytes: Uint8Array, at: number): number => bytes[at]! | (bytes[at + 1]! << 8);
const u32 = (bytes: Uint8Array, at: number): number => (u16(bytes, at) | (u16(bytes, at + 2) << 16)) >>> 0;

export const isZip = (bytes: Uint8Array): boolean => bytes.length > 21 && u32(bytes, 0) === 0x04034b50;

/** Null means that the table is missing, so the file is cut or damaged. */
export function zipEntries(bytes: Uint8Array): ZipEntry[] | null {
  let end = bytes.length - 22;
  const stop = Math.max(0, end - 65_535);
  while (end >= stop && u32(bytes, end) !== 0x06054b50) end -= 1;
  if (end < stop) return null;
  const count = u16(bytes, end + 10);
  let at = u32(bytes, end + 16);
  const entries: ZipEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > bytes.length || u32(bytes, at) !== 0x02014b50) return null;
    const nameEnd = at + 46 + u16(bytes, at + 28);
    entries.push({
      name: decodeName(bytes.subarray(at + 46, nameEnd)), locked: (u16(bytes, at + 8) & 1) === 1, method: u16(bytes, at + 10),
      packedSize: u32(bytes, at + 20), size: u32(bytes, at + 24), offset: u32(bytes, at + 42),
    });
    at = nameEnd + u16(bytes, at + 30) + u16(bytes, at + 32);
  }
  return entries;
}

/** The bytes of one entry, still packed. Null means that they are not where the table says. */
export function packedBytes(bytes: Uint8Array, entry: ZipEntry): Uint8Array | null {
  if (entry.offset + 30 > bytes.length || u32(bytes, entry.offset) !== 0x04034b50) return null;
  const start = entry.offset + 30 + u16(bytes, entry.offset + 26) + u16(bytes, entry.offset + 28);
  return start + entry.packedSize <= bytes.length ? bytes.subarray(start, start + entry.packedSize) : null;
}
