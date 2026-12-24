import { CheckField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { WordToPdfOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<WordToPdfOptions>) {
  const t = words[lang];
  return <CheckField checked={options.bookmarks} onChange={(bookmarks) => set({ bookmarks })} help={t.bookmarksHelp}>{t.bookmarks}</CheckField>;
}
