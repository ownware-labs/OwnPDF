import { Problem } from './errors.ts';
import { fileFormat, type FileFormat, type FoundFormat } from './fileKinds.ts';
import { zipEntries, type ZipEntry } from './zipList.ts';

/** Which files OwnPDF takes, and which files it takes out of a ZIP file. */

const LARGEST = 2_000_000_000;
const MOST_FILES = 500;
/** A small ZIP file can hold a very large amount of the same byte. */
const MOST_UNPACKED = 1_000_000_000;

export function mustHaveSize(bytes: number): void {
  if (!bytes) throw new Problem('empty-file');
  if (bytes > LARGEST) throw new Problem('too-large');
}

/** The format of a file that can be opened. */
export function knownFormat(bytes: Uint8Array, name: string): FileFormat | 'zip' {
  const format = fileFormat(bytes, name);
  if (!format) throw new Problem('unsupported');
  if (format === 'damaged') throw new Problem('damaged');
  if (format === 'locked') throw new Problem('office-locked');
  return format;
}

/** The files of a ZIP file, without its folders. */
export function filesIn(bytes: Uint8Array): ZipEntry[] {
  const entries = zipEntries(bytes);
  if (!entries) throw new Problem('damaged');
  return entries.filter((entry) => !entry.name.endsWith('/'));
}

export function mustFit(entries: ZipEntry[]): void {
  if (entries.reduce((sum, entry) => sum + entry.size, 0) > MOST_UNPACKED) throw new Problem('archive-large');
}

/** The files that the user put into a ZIP file, in the order of their names. */
export function userFiles(bytes: Uint8Array): ZipEntry[] {
  // The system adds hidden files, which are not files of the user.
  const entries = filesIn(bytes).filter((entry) => !/(^|\/)(__MACOSX\/|\.|Thumbs\.db$|desktop\.ini$)/i.test(entry.name));
  if (!entries.length) throw new Problem('empty-archive');
  if (entries.some((entry) => entry.locked)) throw new Problem('archive-locked');
  if (entries.length > MOST_FILES) throw new Problem('archive-large');
  mustFit(entries);
  return entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** A ZIP file inside a ZIP file stays closed. A damaged document comes along, so that the user sees what is wrong with it. */
export const comesAlong = (format: FoundFormat): boolean => format !== null && format !== 'zip';
