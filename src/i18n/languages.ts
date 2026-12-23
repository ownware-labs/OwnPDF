import type { Lang } from '../core/tool.ts';
import { en } from './en.ts';
import { ms } from './ms.ts';
import type { Words } from './words.ts';
import { zh } from './zh.ts';

export const WORDS: Record<Lang, Words> = { en, ms, zh };
export const HTML_LANG: Record<Lang, string> = { en: 'en', ms: 'ms', zh: 'zh-CN' };

export function pickLang(wanted: readonly string[]): Lang {
  for (const tag of wanted) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'en' || base === 'ms' || base === 'zh') return base;
  }
  return 'en';
}
