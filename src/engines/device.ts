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

/** Files that came with "Open with" or "Share", now or later. "lost" has the names of those that the other app does not let us read. */
export function onArrived(take: (files: File[], lost: string[]) => void): () => void {
  const look = async (): Promise<void> => {
    const list = JSON.parse(shell?.arrived() ?? '[]') as { id: string; name: string }[];
    const read = async (id: string, name: string): Promise<File | null> => {
      const answer = await fetch(`./incoming/${id}`);
      return answer.ok ? new File([await answer.blob()], name) : null;
    };
    const files = await Promise.all(list.map(({ id, name }) => read(id, name).catch(() => null)));
    if (list.length) take(files.filter((file) => file !== null), list.filter((_, i) => !files[i]).map(({ name }) => name));
  };
  outside.ownpdfArrived = () => void look();
  void look();
  return () => { delete outside.ownpdfArrived; };
}
