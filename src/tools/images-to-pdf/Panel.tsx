import { RadioField, SelectField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { ImagesOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang, docs, step }: PanelProps<ImagesOptions>) {
  const t = words[lang];
  return (
    <>
      <SelectField label={t.size} value={options.size} onChange={(size) => set({ size })}
        options={[{ value: 'fit', text: t.fit }, { value: 'a4', text: t.a4 }, { value: 'letter', text: t.letter }]} />
      {options.size !== 'fit' && (
        <SelectField label={t.orientation} value={options.orientation} onChange={(orientation) => set({ orientation })}
          options={[{ value: 'auto', text: t.auto }, { value: 'portrait', text: t.portrait }, { value: 'landscape', text: t.landscape }]} />
      )}
      <SelectField label={t.margin} value={options.margin} onChange={(margin) => set({ margin })}
        options={[{ value: 'none', text: t.none }, { value: 'small', text: t.small }, { value: 'big', text: t.big }]} />
      {(step || docs.length > 1) && (
        <RadioField label={t.save} value={options.joined ? 'joined' : 'apart'} onChange={(value) => set({ joined: value === 'joined' })}
          options={[{ value: 'joined', text: t.joined }, { value: 'apart', text: t.apart }]} />
      )}
    </>
  );
}
