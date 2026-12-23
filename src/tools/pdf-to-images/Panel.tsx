import { RadioField, SelectField, TextField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { RenderOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang, docs }: PanelProps<RenderOptions>) {
  const t = words[lang];
  return (
    <>
      <RadioField label={t.format} value={options.format} onChange={(format) => set({ format })}
        options={[{ value: 'jpg', text: t.jpg, help: t.jpgHelp }, { value: 'png', text: t.png, help: t.pngHelp }]} />
      <SelectField label={t.dpi} value={options.dpi} onChange={(dpi) => set({ dpi })}
        options={[{ value: 96, text: t.screen }, { value: 150, text: t.normal }, { value: 300, text: t.print }]} />
      {docs.length === 1 && docs[0]!.pages.length > 1 && <TextField label={t.pages} value={options.pages} onChange={(pages) => set({ pages })} hint={t.pagesHint} />}
    </>
  );
}
