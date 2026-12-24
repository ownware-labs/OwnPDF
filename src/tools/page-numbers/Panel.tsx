import { MARK_WORDS } from '../../i18n/marks.ts';
import { CheckField, NumberField, SelectField, SpotField, TextField } from '../../shell/fields.tsx';
import { TextStyle } from '../../shell/MarkFields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { NumberOptions } from './tool.ts';
import { words } from './words.ts';

const OWN = 'own';

export function Panel({ options, set, lang }: PanelProps<NumberOptions>) {
  const [t, m] = [words[lang], MARK_WORDS[lang]];
  const ready = ['{n}', t.page, t.pageOf];
  const own = !ready.includes(options.format);
  return (
    <>
      <SelectField label={t.what} value={own ? OWN : options.format} onChange={(format) => set({ format: format === OWN ? '- {n} -' : format })}
        options={[{ value: '{n}', text: t.onlyNumber }, { value: t.page, text: t.page.replace('{n}', '1') }, { value: t.pageOf, text: t.pageOf.replace('{n}', '1').replace('{p}', '9') }, { value: OWN, text: t.ownFormat }]} />
      {own && <TextField label={t.own} value={options.format} hint={t.ownHint} onChange={(format) => set({ format })} />}
      <SpotField label={m.place} value={options.spot} names={m.spots} rows={['t', 'b']} onChange={(spot) => set({ spot })} />
      <SelectField label={t.margin} value={options.margin} onChange={(margin) => set({ margin })} options={(['small', 'medium', 'large'] as const).map((value) => ({ value, text: t.margins[value] }))} />
      <div className="field"><CheckField checked={options.facing} onChange={(facing) => set({ facing })} help={t.facingHelp}>{t.facing}</CheckField></div>
      <NumberField label={t.first} value={options.first} onChange={(first) => set({ first })} />
      <TextField label={t.which} value={options.range} hint={m.pagesHint} onChange={(range) => set({ range })} />
      <TextStyle t={m} style={options} set={set} />
    </>
  );
}
