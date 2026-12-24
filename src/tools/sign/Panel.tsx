import type { EditState } from '../../core/editing.ts';
import { MarkSettings } from '../../shell/MarkSettings.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import { words } from './words.ts';

export const Panel = ({ options, set, lang, docs }: PanelProps<EditState>) => (
  <>
    <MarkSettings lang={lang} state={options} pages={docs[0]?.pages ?? []} set={set} />
    <p className="help">{words[lang].help}</p>
  </>
);
