/** The door to the Android app around this page (android/app/src/main/kotlin). In a browser it is not there. */
export interface Shell {
  /** Starts a file in the Downloads folder. The answer is its number, or nothing when it is not possible. */
  begin(name: string): string;
  /** The next piece of the file, as Base64. */
  write(id: string, piece: string): boolean;
  /** The answer is the name that the file has now, or nothing. */
  finish(id: string): string;
  drop(id: string): void;
  /** The bars of the system take the colors of the page. */
  look(dark: boolean): void;
}

const outside = window as { OwnPDFShell?: Shell; ownpdfBack?: () => boolean };
export const shell: Shell | null = outside.OwnPDFShell ?? null;

/** The Android app asks this page first when somebody goes back. True: the page did something. */
export function onBack(act: () => boolean): () => void {
  outside.ownpdfBack = act;
  return () => { delete outside.ownpdfBack; };
}
