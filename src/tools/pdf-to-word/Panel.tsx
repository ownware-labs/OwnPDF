import { CheckField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { PdfToWordOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<PdfToWordOptions>) {
  const t = words[lang];
  return (
    <>
      <CheckField checked={options.pageBreaks} onChange={(pageBreaks) => set({ pageBreaks })} help={t.breaksHelp}>{t.breaks}</CheckField>
      <CheckField checked={options.withoutEdges} onChange={(withoutEdges) => set({ withoutEdges })} help={t.edgesHelp}>{t.edges}</CheckField>
    </>
  );
}
