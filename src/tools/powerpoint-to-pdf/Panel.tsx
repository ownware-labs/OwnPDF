import { CheckField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { PowerpointToPdfOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<PowerpointToPdfOptions>) {
  const t = words[lang];
  return (
    <>
      <CheckField checked={options.notes} onChange={(notes) => set({ notes })} help={t.notesHelp}>{t.notes}</CheckField>
      <CheckField checked={options.hiddenSlides} onChange={(hiddenSlides) => set({ hiddenSlides })}>{t.hidden}</CheckField>
    </>
  );
}
