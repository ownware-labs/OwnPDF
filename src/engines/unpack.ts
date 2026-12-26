import { inflateSync } from 'fflate';
import { Problem } from '../core/errors.ts';
import { applePdf, fileFormat } from '../core/fileKinds.ts';
import { comesAlong, filesIn, mustFit, userFiles } from '../core/intake.ts';
import type { FileFormat } from '../core/types.ts';
import { packedBytes, type ZipEntry } from '../core/zipList.ts';
import type { Unpacked } from './protocol.ts';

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

/** Every file of a ZIP file, by its path. */
export function unpackAll(bytes: Uint8Array): Map<string, Uint8Array<ArrayBuffer>> {
  const entries = filesIn(bytes);
  mustFit(entries);
  return new Map(entries.map((entry) => [entry.name, unpack(bytes, entry)]));
}

/** The files of a ZIP file that a tool can use. */
export function unpackFiles(bytes: Uint8Array): Unpacked {
  const entries = userFiles(bytes);
  const files = entries.flatMap((entry) => {
    const content = unpack(bytes, entry);
    const name = entry.name.split('/').at(-1)!;
    return comesAlong(fileFormat(content, name)) ? [{ name, blob: new Blob([content]) }] : [];
  });
  if (!files.length) throw new Problem('empty-archive');
  return { files, skipped: entries.length - files.length };
}

/** The PDF that some Apple files carry. */
export function appleContent(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const entry = applePdf(filesIn(bytes));
  if (!entry) throw new Problem('apple-file');
  return unpack(bytes, entry);
}

/** Finds problems when the file is added, and not only when the work starts. */
export function checkDocument(bytes: Uint8Array, format: FileFormat): void {
  if (format === 'pages' || format === 'numbers' || format === 'key') appleContent(bytes);
}
