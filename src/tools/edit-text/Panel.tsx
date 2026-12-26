import { changeBlock, chosenEdit, isChanged, resetBlock, type TextEditOptions } from '../../core/edit/options.ts';
import { formatPages } from '../../core/ranges.ts';
import { MARK_WORDS } from '../../i18n/marks.ts';
import { WORDS } from '../../i18n/languages.ts';
import { CheckField, ColorField, NumberField, SelectField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang, docs }: PanelProps<TextEditOptions>) {
  const [t, marks] = [words[lang], MARK_WORDS[lang]];
  const { page, edits, said, blank } = options;
  const facts = docs[0]?.pages[page - 1];
  if (!facts) return null;
  const chosen = chosenEdit(options);
  const change = (patch: Parameters<typeof changeBlock>[1]) => set(changeBlock(options, patch, facts));
  const replaced = said.filter((entry) => entry.page === page && entry.code === 'font-replaced');
  return (
    <>
      <p className="help" role="status">{blank === page ? t.blank : t.help}</p>
      {chosen && (
        <section aria-label={t.chosen} key={`${chosen.page} ${chosen.block.id}`}>
          <SelectField label={marks.font} value={chosen.font} onChange={(font) => change({ font })}
            options={[{ value: 'own', text: t.own }, ...(['sans', 'serif', 'mono'] as const).map((value) => ({ value, text: marks.fonts[value] }))]} />
          <div className="pair">
            <NumberField decimal label={marks.size} value={Math.round(chosen.size * 10) / 10 || NaN} onChange={(size) => change({ size: size || 0 })} />
            <ColorField label={marks.color} value={chosen.color ?? chosen.block.color} onChange={(color) => change({ color })} />
          </div>
          {chosen.font !== 'own' && <div className="field"><CheckField checked={chosen.bold} onChange={(bold) => change({ bold })}>{marks.bold}</CheckField></div>}
          <div className="side-list"><button type="button" className="plain" disabled={!isChanged(chosen)} onClick={() => set(resetBlock(options))}>{t.restore}</button></div>
        </section>
      )}
      {replaced.map(({ code, detail }) => <p key={detail} className="note"><strong>{WORDS[lang].problem[code].title}.</strong> {WORDS[lang].problem[code].help} <span>{detail}</span></p>)}
      {edits.length > 0 && <p className="help">{t.changed(edits.length, formatPages([...new Set(edits.map((edit) => edit.page))]))}</p>}
      <p className="help">{t.also}</p>
    </>
  );
}
