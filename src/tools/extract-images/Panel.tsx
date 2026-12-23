import { CheckField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { PictureOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<PictureOptions>) {
  const t = words[lang];
  return (
    <>
      <p className="help">{t.help}</p>
      <div className="field"><CheckField checked={options.skipSmall} onChange={(skipSmall) => set({ skipSmall })} help={t.skipHelp}>{t.skip}</CheckField></div>
    </>
  );
}
