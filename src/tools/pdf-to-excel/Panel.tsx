import { RadioField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { PdfToExcelOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<PdfToExcelOptions>) {
  const t = words[lang];
  return (
    <RadioField label={t.sheets} value={options.sheets} onChange={(sheets) => set({ sheets })}
      options={[{ value: 'table', text: t.table, help: t.tableHelp }, { value: 'one', text: t.one, help: t.oneHelp }, { value: 'page', text: t.page, help: t.pageHelp }]} />
  );
}
