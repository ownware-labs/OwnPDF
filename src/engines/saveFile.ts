import { shell } from './device.ts';
import { giveToShell } from './shellFiles.ts';

/** What the Android app does with the last file, or with files from another app. A browser shows its own downloads, so there it stays null. */
export type SaveNote = { kind: 'busy' } | { kind: 'reading' } | { kind: 'saved'; name: string } | { kind: 'failed' } | { kind: 'unread'; names: string[] };

let note: SaveNote | null = null;
const watchers = new Set<() => void>();
const tell = (next: SaveNote | null): void => {
  note = next;
  for (const watcher of watchers) watcher();
};
export const saveNote = {
  get: (): SaveNote | null => note,
  subscribe: (watcher: () => void): (() => void) => { watchers.add(watcher); return () => { watchers.delete(watcher); }; },
  clear: (): void => tell(null),
  reading: (): void => tell({ kind: 'reading' }),
  unread: (names: string[]): void => tell({ kind: 'unread', names }),
};

/** Hands a finished file to the browser's own download, or to the Android app. */
export function saveFile(name: string, blob: Blob): void {
  if (shell) {
    tell({ kind: 'busy' });
    void giveToShell(shell, 'save', name, blob).then((saved) => tell(saved ? { kind: 'saved', name: saved.name } : { kind: 'failed' }));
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

/** Opens the list of apps that can take the files. Only the Android app has it. */
export async function shareFiles(files: { name: string; blob: Blob }[]): Promise<void> {
  if (!shell) return;
  tell({ kind: 'busy' });
  const ids: string[] = [];
  for (const { name, blob } of files) {
    const given = await giveToShell(shell, 'share', name, blob);
    if (!given) return tell({ kind: 'failed' });
    ids.push(given.id);
  }
  tell(null);
  shell.share(JSON.stringify(ids));
}

/** Opens Android's print window with the PDF itself. */
export async function printFile(name: string, blob: Blob): Promise<void> {
  if (!shell) return;
  const given = await giveToShell(shell, 'print', name, blob);
  if (given) shell.print(given.id);
  else tell({ kind: 'failed' });
}
