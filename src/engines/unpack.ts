import { inflateSync } from 'fflate';
import { Problem } from '../core/errors.ts';
import { applePdf, fileFormat } from '../core/fileKinds.ts';
import type { FileFormat } from '../core/types.ts';
import { packedBytes, zipEntries, type ZipEntry } from '../core/zipList.ts';
import type { Unpacked } from './protocol.ts';

const MAX_FILES = 500;
/** A small ZIP file can hold a very large amount of the same byte. */
const MAX_BYTES = 1_000_000_000;

/** Opens one entry. The size in the table is the limit, so a wrong table cannot fill the memory. */
function unpack(bytes: Uint8Array, entry: ZipEntry): Uint8Array<ArrayBuffer> {
  const packed = packedBytes(bytes, entry);
  if (!packed || (entry.method !== 0 && entry.method !== 8)) throw new Problem('damaged', entry.name);
  if (entry.method === 0) return new Uint8Array(packed);
  try {
    const out = inflateSync(packed, { out: new Uint8Array(entry.size) });
    if (out.length !== entry.size) throw new Error('size');
    return out as Uint8Array<ArrayBuffer>;
  } catch {
    throw new Problem('damaged', entry.name);
  }
}

function listOf(bytes: Uint8Array): ZipEntry[] {
  const entries = zipEntries(bytes);
  if (!entries) throw new Problem('damaged');
  return entries.filter((entry) => !entry.name.endsWith('/'));
}

function checkSize(entries: ZipEntry[]): void {
  if (entries.reduce((sum, entry) => sum + entry.size, 0) > MAX_BYTES) throw new Problem('archive-large');
}

/** Every file of a ZIP file, by its path. */
export function unpackAll(bytes: Uint8Array): Map<string, Uint8Array<ArrayBuffer>> {
  const entries = listOf(bytes);
  checkSize(entries);
  return new Map(entries.map((entry) => [entry.name, unpack(bytes, entry)]));
}

/** The files of a ZIP file that a tool can use, in the order of their names. ZIP files inside it stay closed. */
export function unpackFiles(bytes: Uint8Array): Unpacked {
  // macOS adds hidden files, which are not files of the user.
  const entries = listOf(bytes).filter((entry) => !/(^|\/)(__MACOSX\/|\.|Thumbs\.db$|desktop\.ini$)/i.test(entry.name));
  if (!entries.length) throw new Problem('empty-archive');
  if (entries.some((entry) => entry.locked)) throw new Problem('archive-locked');
  if (entries.length > MAX_FILES) throw new Problem('archive-large');
  checkSize(entries);
  const found = entries.flatMap((entry) => {
    const content = unpack(bytes, entry);
    const name = entry.name.split('/').at(-1)!;
    const format = fileFormat(content, name);
    return format && format !== 'zip' ? [{ path: entry.name, name, blob: new Blob([content]) }] : [];
  });
  if (!found.length) throw new Problem('empty-archive');
  found.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
  return { files: found.map(({ name, blob }) => ({ name, blob })), skipped: entries.length - found.length };
}

/** The PDF that some Apple files carry. */
export function appleContent(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const entry = applePdf(listOf(bytes));
  if (!entry) throw new Problem('apple-file');
  return unpack(bytes, entry);
}

/** Finds problems when the file is added, and not only when the work starts. */
export function checkDocument(bytes: Uint8Array, format: FileFormat): void {
  if (format === 'pages' || format === 'numbers' || format === 'key') appleContent(bytes);
}
