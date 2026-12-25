import { LANGS, type Lang } from '../core/tool.ts';

/** Only the language and the colors are here. Workflows have their own store. Documents and passwords are never stored. */
export interface Settings { lang: Lang | null; theme: 'light' | 'dark' | null }
const KEY = 'ownpdf-settings';

export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return { lang: LANGS.find((lang) => lang === saved.lang) ?? null, theme: saved.theme === 'dark' || saved.theme === 'light' ? saved.theme : null };
  } catch {
    return { lang: null, theme: null };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private windows can block storage. The choice then lasts until the page closes.
  }
}
