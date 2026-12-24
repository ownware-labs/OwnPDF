import { changedAnswers, type FillOptions } from '../../core/forms.ts';
import { formatPages } from '../../core/ranges.ts';
import { EDITOR_WORDS } from '../../i18n/editor.ts';
import { CheckField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang }: PanelProps<FillOptions>) {
  const [t, e] = [words[lang], EDITOR_WORDS[lang]];
  const { fields, answers, lock } = options;
  if (!fields) return null;
  if (!fields.length) return <p className="help">{t.none}</p>;
  const names = new Set(fields.map((field) => field.name));
  return (
    <>
      <p className="help">{e.fieldsOn(formatPages([...new Set(fields.map((field) => field.page))]))}</p>
      <p className="help" role="status">{e.answered(Object.keys(changedAnswers(fields, answers)).length, names.size)}</p>
      <div className="field"><CheckField checked={lock} onChange={(on) => set({ lock: on })} help={t.lockHelp}>{t.lock}</CheckField></div>
    </>
  );
}
