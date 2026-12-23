import { RadioField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { ExtractOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<ExtractOptions>) {
  const t = words[lang];
  return <RadioField label={t.save} value={options.joined ? 'joined' : 'apart'} onChange={(value) => set({ joined: value === 'joined' })}
    options={[{ value: 'joined', text: t.joined }, { value: 'apart', text: t.apart }]} />;
}
