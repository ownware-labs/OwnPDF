/** The Office pack is LibreOffice as WebAssembly. It is large, so the user loads it once, after the app has shown its size. */

/** Change this when scripts/office-pack.ts makes different files. Then each device loads the pack again. */
export const PACK_VERSION = '24.8-1';
export const PACK_FOLDER = 'office/';

export interface PackInfo { version: string; files: { name: string; size: number }[] }

/** Many hosts answer an unknown address with their start page, so the answer is checked before use. */
export function readPackInfo(value: unknown): PackInfo | null {
  const info = value as Partial<PackInfo> | null;
  if (info?.version !== PACK_VERSION || !Array.isArray(info.files) || !info.files.length) return null;
  return info.files.every((file) => typeof file?.name === 'string' && typeof file.size === 'number') ? (info as PackInfo) : null;
}

export const packBytes = (info: PackInfo): number => info.files.reduce((sum, file) => sum + file.size, 0);

/**
 * "missing": this copy of the app came without the pack. "offered": the user can load it. "reload": the pack is here, but the page
 * must load once more before the engine can start. "blocked": it did so already, and this browser window still does not allow it.
 */
export type PackState = { kind: 'checking' | 'missing' | 'reload' | 'blocked' | 'ready' } | { kind: 'offered'; bytes: number; failed: boolean } | { kind: 'loading'; done: number; total: number };
