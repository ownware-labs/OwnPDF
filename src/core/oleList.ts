/** Reads the table of an OLE file, the container of DOC, XLS and PPT. Office also puts files with a password into one. */

export interface OleStream { name: string; start: number; size: number }

const u16 = (bytes: Uint8Array, at: number): number => (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8);
const u32 = (bytes: Uint8Array, at: number): number => (u16(bytes, at) | (u16(bytes, at + 2) << 16)) >>> 0;
const SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const LAST = 0xfffffffa;

export const isOle = (bytes: Uint8Array): boolean => SIGNATURE.every((value, i) => bytes[i] === value);

/** "start" is the place in the file. It counts only for a stream of at least 4096 bytes: smaller ones are kept elsewhere. */
export function oleStreams(bytes: Uint8Array): OleStream[] {
  const sectorSize = 1 << Math.min(u16(bytes, 30), 12);
  const place = (sector: number): number => (sector + 1) * sectorSize;
  /** The list of sectors is itself in sectors. The header names the first 109 of those. */
  const next = (sector: number): number => {
    const table = Math.floor(sector / (sectorSize / 4));
    return table < 109 ? u32(bytes, place(u32(bytes, 76 + table * 4)) + (sector % (sectorSize / 4)) * 4) : LAST;
  };
  const streams: OleStream[] = [];
  let sector = u32(bytes, 48);
  for (let round = 0; sector < LAST && round < 1000 && place(sector) < bytes.length; round += 1, sector = next(sector)) {
    for (let at = place(sector); at < place(sector) + sectorSize; at += 128) {
      const length = u16(bytes, at + 64);
      if (bytes[at + 66] !== 2 || length < 2 || length > 64) continue;
      const name = Array.from({ length: length / 2 - 1 }, (_, i) => String.fromCharCode(u16(bytes, at + i * 2))).join('');
      streams.push({ name, start: place(u32(bytes, at + 116)), size: u32(bytes, at + 120) });
    }
  }
  return streams;
}

/** Word has a flag for a password near the start. Excel has a record for it (type 47) in front of all others that matter. */
export function oleLocked(bytes: Uint8Array, streams: OleStream[]): boolean {
  const find = (...names: string[]) => streams.find((stream) => names.includes(stream.name));
  if (find('EncryptedPackage', 'EncryptedSummary')) return true;
  const word = find('WordDocument');
  if (word) return (u16(bytes, word.start + 10) & 0x0100) !== 0;
  const book = find('Workbook', 'Book');
  if (!book) return false;
  for (let at = book.start, i = 0; i < 12 && at + 4 < bytes.length; i += 1, at += 4 + u16(bytes, at + 2)) if (u16(bytes, at) === 47) return true;
  return false;
}
