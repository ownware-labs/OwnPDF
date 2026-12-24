import { CheckField, RadioField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { PdfToTextOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<PdfToTextOptions>) {
  const t = words[lang];
  return (
    <>
      <RadioField label={t.layout} value={options.layout} onChange={(layout) => set({ layout })}
        options={[{ value: 'flow', text: t.flow, help: t.flowHelp }, { value: 'places', text: t.places, help: t.placesHelp }]} />
      {options.layout === 'flow' && <CheckField checked={options.withoutEdges} onChange={(withoutEdges) => set({ withoutEdges })} help={t.edgesHelp}>{t.edges}</CheckField>}
    </>
  );
}
