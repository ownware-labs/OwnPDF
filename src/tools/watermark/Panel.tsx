import { MARK_WORDS } from '../../i18n/marks.ts';
import { AreaField, CheckField, RadioField, RangeField, SelectField, SpotField, TextField } from '../../shell/fields.tsx';
import { PictureField, TextStyle } from '../../shell/MarkFields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { WatermarkOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang, pickPicture }: PanelProps<WatermarkOptions>) {
  const [t, m] = [words[lang], MARK_WORDS[lang]];
  return (
    <>
      <RadioField label={t.kind} value={options.kind} onChange={(kind) => set({ kind })} options={[{ value: 'text', text: t.asText }, { value: 'picture', text: t.asPicture }]} />
      {options.kind === 'text' ? (
        <>
          <AreaField label={m.text} value={options.text} placeholder={t.example} rows={2} onChange={(text) => set({ text })} />
          <TextStyle t={m} style={options} set={set} />
        </>
      ) : (
        <>
          <PictureField t={m} picture={options.picture} onPick={() => pickPicture((picture) => set({ picture }))} />
          <RangeField label={t.share} value={options.share} min={5} max={100} step={5} unit="%" onChange={(share) => set({ share })} />
        </>
      )}
      <RangeField label={m.opacity} value={options.strength} min={5} max={100} step={5} unit="%" onChange={(strength) => set({ strength })} />
      <SelectField label={m.angle} value={options.angle} onChange={(angle) => set({ angle })} options={[0, 45, 90, 180, 270, 315].map((value) => ({ value, text: t.angles[value]! }))} />
      <div className="field"><CheckField checked={options.everywhere} onChange={(everywhere) => set({ everywhere })}>{t.everywhere}</CheckField></div>
      {!options.everywhere && <SpotField label={m.place} value={options.spot} names={m.spots} rows={['t', 'm', 'b']} onChange={(spot) => set({ spot })} />}
      <TextField label={t.which} value={options.range} hint={m.pagesHint} onChange={(range) => set({ range })} />
      <RadioField label={t.layer} value={options.under ? 'under' : 'over'} onChange={(layer) => set({ under: layer === 'under' })} options={[{ value: 'over', text: t.over }, { value: 'under', text: t.under, help: t.underHelp }]} />
    </>
  );
}
