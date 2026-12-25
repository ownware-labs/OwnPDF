import { CheckField, NumberField, RadioField, TextField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { SplitOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang, step }: PanelProps<SplitOptions>) {
  const t = words[lang];
  return (
    <>
      <RadioField label={t.how} value={options.mode} onChange={(mode) => set({ mode })} options={[
        ...(step ? [] : [{ value: 'cuts' as const, text: t.cuts, help: t.cutsHelp }]), { value: 'every', text: t.every }, { value: 'ranges', text: t.ranges }, { value: 'size', text: t.size, help: t.sizeHelp },
      ]} />
      {options.mode === 'every' && <NumberField label={t.everyLabel} value={options.every} onChange={(every) => set({ every })} />}
      {options.mode === 'size' && <NumberField label={t.sizeLabel} value={options.sizeMb} onChange={(sizeMb) => set({ sizeMb })} decimal />}
      {options.mode === 'ranges' && (
        <>
          <TextField label={t.rangesLabel} value={options.ranges} onChange={(ranges) => set({ ranges })} hint={t.rangesHint} />
          <CheckField checked={options.joinRanges} onChange={(joinRanges) => set({ joinRanges })}>{t.join}</CheckField>
        </>
      )}
    </>
  );
}
