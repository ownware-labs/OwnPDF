import type { FileUse, Shell } from './device.ts';

const PIECE = 768 * 1024;

const base64 = (part: Blob): Promise<string> => new Promise((done, stop) => {
  const reader = new FileReader();
  reader.onload = () => done((reader.result as string).split(',')[1] ?? '');
  reader.onerror = () => stop(reader.error ?? new Error('unreadable'));
  reader.readAsDataURL(part);
});

/** Gives a file to the Android app, piece by piece, so a large file is never in the memory twice. Null: it was not possible. */
export async function giveToShell(shell: Shell, use: FileUse, name: string, blob: Blob): Promise<{ id: string; name: string } | null> {
  const id = shell.begin(name, use);
  if (!id) return null;
  try {
    for (let at = 0; at < blob.size; at += PIECE) if (!shell.write(id, await base64(blob.slice(at, at + PIECE)))) throw new Error('not written');
    const written = shell.finish(id);
    return written ? { id, name: written } : null;
  } catch {
    shell.drop(id);
    return null;
  }
}
