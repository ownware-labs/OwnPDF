import { stored } from './stored.ts';

/** "share" and "print": the file goes to the shell first, and "share" or "print" below then uses it. */
export type FileUse = 'save' | 'share' | 'print';

/** The door to the Android app around this page (PageDoor.kt). In a browser it is not there. */
export interface Shell {
  /** Starts a file. The answer is its number, or nothing when it is not possible. */
  begin(name: string, use: FileUse): string;
  /** The next piece of the file, as Base64. */
  write(id: string, piece: string): boolean;
  /** The answer is the name that the file has now, or nothing. */
  finish(id: string): string;
  drop(id: string): void;
  /** Opens Android's list of apps. "ids" is a JSON list of files that are finished. */
  share(ids: string): void;
  /** Opens Android's print window. */
  print(id: string): void;
  /** The files from other apps that this page has not seen yet, as a JSON list. */
  arrived(): string;
  /** The bars of the system take the colors of the page. */
  look(dark: boolean): void;
}

const outside = window as { OwnPDFShell?: Shell; ownpdfBack?: () => boolean; ownpdfArrived?: () => void };
export const shell: Shell | null = outside.OwnPDFShell ?? null;

/** The Android app asks this page first when somebody goes back. True: the page did something. */
export function onBack(act: () => boolean): () => void {
  outside.ownpdfBack = act;
  return () => { delete outside.ownpdfBack; };
}

const PIECE = 8 * 1024 * 1024;

/** Reads a file in pieces, so that the memory of the page never holds all of it, and full storage shows early. */
async function receive(answer: Response): Promise<Blob> {
  const reader = answer.body!.getReader();
  const pieces: Blob[] = [];
  let parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (let end = false; !end;) {
    const { done, value } = await reader.read();
    if (value) {
      parts.push(value);
      size += value.length;
    }
    end = done;
    if (size < PIECE && !end) continue;
    pieces.push(await stored(new Blob(parts)));
    [parts, size] = [[], 0];
  }
  return new Blob(pieces);
}

/** Files that came with "Open with" or "Share", now or later. "lost" has the names of those that this page cannot read. */
export function onArrived(start: () => void, take: (files: File[], lost: string[]) => void): () => void {
  const look = async (): Promise<void> => {
    const list = JSON.parse(shell?.arrived() ?? '[]') as { id: string; name: string }[];
    if (!list.length) return;
    start();
    const read = async (id: string, name: string): Promise<File | null> => {
      const answer = await fetch(`./incoming/${id}`);
      return answer.ok ? new File([await receive(answer)], name) : null;
    };
    const files = await Promise.all(list.map(({ id, name }) => read(id, name).catch(() => null)));
    take(files.filter((file) => file !== null), list.filter((_, i) => !files[i]).map(({ name }) => name));
  };
  outside.ownpdfArrived = () => void look();
  void look();
  return () => { delete outside.ownpdfArrived; };
}
