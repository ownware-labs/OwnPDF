import { Zip, ZipPassThrough } from 'fflate';
import { bytesOf } from './bytes.ts';
import type { OutputFile } from './protocol.ts';

/** PDF, JPG and PNG are already compressed, so the ZIP only stores them. */
export async function zipFiles(files: OutputFile[], progress: (done: number, total: number) => void): Promise<Blob> {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let failure: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error) failure = error;
    else parts.push(chunk as Uint8Array<ArrayBuffer>);
  });
  for (const [i, file] of files.entries()) {
    progress(i, files.length);
    const entry = new ZipPassThrough(file.name);
    zip.add(entry);
    entry.push(await bytesOf(file.blob), true);
  }
  zip.end();
  if (failure) throw failure;
  return new Blob(parts, { type: 'application/zip' });
}
