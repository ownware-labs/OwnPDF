import { currentResult, type CompareOptions } from '../../core/compare/options.ts';
import { placeText } from '../../core/compare/report.ts';
import { formatPages } from '../../core/ranges.ts';
import { COMPARE_WORDS } from '../../i18n/compare.ts';
import { CheckField, RadioField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';

/** The list shows the start of a long text. The page shows all of it. */
const LONGEST = 300;
const cut = (text: string): string => (text.length > LONGEST ? `${text.slice(0, LONGEST)} ...` : text);

export function Panel({ options, set, lang, docs }: PanelProps<CompareOptions>) {
  const t = COMPARE_WORDS[lang];
  const { mode, at, step, every } = options;
  const result = currentResult(docs, options);
  if (docs.length < 2) return null;
  const empty = mode === 'words' && result ? (['old', 'new'] as const).filter((side) => result.empty[side].length) : [];
  return (
    <>
      <RadioField label={t.how} value={mode} onChange={(next) => set({ mode: next })} options={[{ value: 'words', text: t.words, help: t.wordsHelp }, { value: 'look', text: t.look, help: t.lookHelp }]} />
      {!result && <p className="help" role="status">{step.total ? t.workingPage(step.done + 1, step.total) : t.working}</p>}
      {empty.length > 0 && <p className="help">{empty.map((side) => t.empty(t[side], formatPages(result!.empty[side]))).join(' ')} {t.emptyHelp}</p>}
      {result && !result.changes.length && !empty.length && <p className="help">{t.same[mode]}</p>}
      {result && result.changes.length > 0 && (
        <>
          <div role="status"><h3 className="change-count">{t.count(result.changes.length)}</h3></div>
          <ol className="change-list" aria-label={t.list}>
            {result.changes.map((change) => {
              const pictured = !change.old.text && !change.new.text;
              return (
                <li key={change.id}>
                  <button type="button" className={change.kind} aria-current={change.id === at || undefined} onClick={() => set({ at: change.id })}>
                    <span><b>{pictured && change.kind === 'changed' ? t.looks : t.kinds[change.kind]}</b>, {placeText(change, t)}</span>
                    {change.old.text && <del>{cut(change.old.text)}</del>}
                    {change.new.text && <ins>{cut(change.new.text)}</ins>}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="field"><CheckField checked={every} onChange={(on) => set({ every: on })}>{t.every}</CheckField></div>
        </>
      )}
    </>
  );
}
