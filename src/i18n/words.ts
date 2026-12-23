import type { ProblemCode } from '../core/errors.ts';
import type { Category, Lang } from '../core/tool.ts';
import { en } from './en.ts';
import { ms } from './ms.ts';
import { zh } from './zh.ts';

/** Every text of the shell. Each tool brings its own words in its folder. */
export interface Words {
  langName: string;
  find: string; offline: string; language: string; useLight: string; useDark: string; home: string;
  headline: string; intro: string; chooseFiles: string; dropHere: string; noTool: string;
  legendPage: string; legendResult: string; legendAction: string;
  toolsForFile: string; otherFile: string; opening: string;
  files: string; pages: string; addFiles: string; replaceFile: string; sort: string; view: string;
  countFiles: (n: number) => string; countPages: (n: number) => string; needAttention: (n: number) => string;
  /** Joins facts in one line: "3 files, 12 pages". */
  comma: string;
  scale: (cm: number) => string;
  moveEarlier: string; moveLater: string; turnLeft: string; turnRight: string; remove: string; copy: string;
  pickAll: string; pickNone: string; picked: (n: number) => string; pageNumber: (n: number) => string; cutAfter: (n: number) => string; undoPages: string;
  settings: string; fileName: string; whichPages: string; pagesHint: string;
  working: string; cancel: string; ready: (n: number) => string;
  download: string; downloadAll: string; downloadOne: (name: string) => string; preparingZip: string;
  size: string; check: string; checkOk: string; continueWith: string; startAgain: string; changeSettings: string; moreFiles: (n: number) => string;
  password: string; ownerPassword: string; openFile: string; oneFileOnly: string; forFile: string;
  category: Record<Category, string>;
  problem: Record<ProblemCode, { title: string; help: string }>;
  updateReady: string; reload: string; errorTitle: string; errorHelp: string;
}

export const WORDS: Record<Lang, Words> = { en, ms, zh };
export const HTML_LANG: Record<Lang, string> = { en: 'en', ms: 'ms', zh: 'zh-CN' };

export function pickLang(wanted: readonly string[]): Lang {
  for (const tag of wanted) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'en' || base === 'ms' || base === 'zh') return base;
  }
  return 'en';
}
