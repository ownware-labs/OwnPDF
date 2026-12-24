import type { Level } from '../../core/compress.ts';
import { NumberField, RadioField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { CompressOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<CompressOptions>) {
  const t = words[lang];
  const levels = (['light', 'medium', 'strong'] as const).map((value) => ({ value, ...t.levels[value] }));
  return (
    <>
      <RadioField<Level | 'target'> label={t.how} value={options.mode === 'target' ? 'target' : options.level} options={[...levels, { value: 'target', text: t.target, help: t.targetHelp }]}
        onChange={(value) => set(value === 'target' ? { mode: 'target' } : { mode: 'level', level: value })} />
      {options.mode === 'target' && <NumberField label={t.targetLabel} value={options.targetMb} onChange={(targetMb) => set({ targetMb })} decimal />}
      <p className="help">{t.help}</p>
    </>
  );
}
