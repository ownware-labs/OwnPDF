import { CheckField, RadioField, SelectField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { ScanOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<ScanOptions>) {
  const t = words[lang];
  return (
    <>
      <div className="field"><CheckField help={t.straightenHelp} checked={options.straighten} onChange={(straighten) => set({ straighten })}>{t.straighten}</CheckField></div>
      <RadioField label={t.look} value={options.look} onChange={(look) => set({ look })} options={(['colour', 'grey', 'black', 'photo'] as const).map((value) => ({ value, ...t.looks[value] }))} />
      <SelectField label={t.size} value={options.size} onChange={(size) => set({ size })} options={[{ value: 'a4', text: t.a4 }, { value: 'letter', text: t.letter }, { value: 'fit', text: t.fit }]} />
    </>
  );
}
