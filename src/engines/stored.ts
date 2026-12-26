import { Problem } from '../core/errors.ts';

/**
 * Connector. A browser keeps files outside the memory of the page, and gives them only a part of the free storage. When that part is full,
 * Chromium still makes the file without a word. Only somebody who reads it sees the problem.
 */
export async function stored(blob: Blob): Promise<Blob> {
  try {
    await blob.slice(-1).arrayBuffer();
  } catch {
    // The words of the browser speak of missing rights, and that would mislead.
    throw new Problem('no-space');
  }
  return blob;
}
