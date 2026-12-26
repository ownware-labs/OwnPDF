import { shell, type Shell } from './device.ts';

/** Null as "name": the file could not be saved. */
export interface SaveNote { name: string | null }

const PIECE = 768 * 1024;
let note: SaveNote | null = null;
const watchers = new Set<() => void>();
const tell = (next: SaveNote | null): void => {
  note = next;
  for (const watcher of watchers) watcher();
};
/** What the Android app did with the last file. A browser shows its own downloads, so there it stays null. */
export const saveNote = {
  get: (): SaveNote | null => note,
  subscribe: (watcher: () => void): (() => void) => { watchers.add(watcher); return () => { watchers.delete(watcher); }; },
  clear: (): void => tell(null),
};

const base64 = (part: Blob): Promise<string> => new Promise((done, stop) => {
  const reader = new FileReader();
  reader.onload = () => done((reader.result as string).split(',')[1] ?? '');
  reader.onerror = () => stop(reader.error ?? new Error('unreadable'));
  reader.readAsDataURL(part);
});

/** Piece by piece, so a large file is never in the memory twice. */
async function giveToShell(to: Shell, name: string, blob: Blob): Promise<string | null> {
  const id = to.begin(name);
  if (!id) return null;
  try {
    for (let at = 0; at < blob.size; at += PIECE) if (!to.write(id, await base64(blob.slice(at, at + PIECE)))) throw new Error('not written');
    return to.finish(id) || null;
  } catch {
    to.drop(id);
    return null;
  }
}

/** Hands a finished file to the browser's own download, or to the Android app. */
export function saveFile(name: string, blob: Blob): void {
  if (shell) {
    tell(null);
    void giveToShell(shell, name, blob).then((saved) => tell({ name: saved }));
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
