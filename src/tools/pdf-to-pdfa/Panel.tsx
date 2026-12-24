import type { Level } from '../../core/archive/level.ts';
import { RadioField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { PdfaOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<PdfaOptions>) {
  const t = words[lang];
  return (
    <>
      <RadioField label={t.level} value={options.level} onChange={(level: Level) => set({ level })} options={(['2b', '2u', '3b'] as const).map((level) => ({ value: level, text: `PDF/A-${level}`, help: t.levels[level] }))} />
      <p className="help">{t.how}</p>
    </>
  );
}
