import { RadioField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { ExcelToPdfOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<ExcelToPdfOptions>) {
  const t = words[lang];
  return <RadioField label={t.layout} value={options.sheets} onChange={(sheets) => set({ sheets })} options={[{ value: 'print', text: t.print, help: t.printHelp }, { value: 'sheet', text: t.sheet, help: t.sheetHelp }]} />;
}
