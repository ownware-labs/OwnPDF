import { RadioField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { AnyToPdfOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<AnyToPdfOptions>) {
  const t = words[lang];
  return <RadioField label={t.save} value={options.joined ? 'joined' : 'apart'} onChange={(value) => set({ joined: value === 'joined' })} options={[{ value: 'apart', text: t.apart }, { value: 'joined', text: t.joined, help: t.joinedHelp }]} />;
}
