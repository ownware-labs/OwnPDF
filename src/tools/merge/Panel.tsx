import { CheckField, SelectField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { MergeOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<MergeOptions>) {
  const t = words[lang];
  return (
    <>
      <SelectField label={t.pageSize} value={options.pageSize} onChange={(pageSize) => set({ pageSize })}
        options={[{ value: 'keep', text: t.keep }, { value: 'a4', text: t.a4 }]} />
      <div className="field">
        <CheckField checked={options.bookmarks} onChange={(bookmarks) => set({ bookmarks })}>{t.bookmarks}</CheckField>
        <CheckField checked={options.oddStart} onChange={(oddStart) => set({ oddStart })} help={t.oddHelp}>{t.oddStart}</CheckField>
      </div>
    </>
  );
}
