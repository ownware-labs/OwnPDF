import { RadioField, SelectField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { FlattenOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<FlattenOptions>) {
  const t = words[lang];
  return (
    <>
      <RadioField label={t.how} value={options.mode} onChange={(mode) => set({ mode })} options={[
        { value: 'marks', text: t.marks, help: t.marksHelp }, { value: 'pictures', text: t.pictures, help: t.picturesHelp },
      ]} />
      {options.mode === 'pictures' && <SelectField label={t.dpi} value={options.dpi} onChange={(dpi) => set({ dpi })} options={[{ value: 100, text: t.low }, { value: 150, text: t.normal }, { value: 300, text: t.high }]} />}
    </>
  );
}
