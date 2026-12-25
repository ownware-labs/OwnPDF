import type { FormEvent } from 'react';
import { formatPages } from '../../core/ranges.ts';
import { markPage, type RedactOptions } from '../../core/redact/options.ts';
import { CheckField, RadioField, TextField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang, docs }: PanelProps<RedactOptions>) {
  const t = words[lang];
  const { find, whole, ask, found, color, keepBookmarks, page, drawing: { marks } } = options;
  const facts = docs[0]?.pages[page - 1];
  if (!facts) return null;
  const search = (event: FormEvent) => {
    event.preventDefault();
    if (find.trim() && !ask) set({ ask: { kind: 'text', text: find, whole }, found: null });
  };
  const result = found && [found.places ? t.found(found.places, found.pages) : !found.known && found.blind < docs[0]!.pages.length && t.none, found.known > 0 && t.already(found.known), found.blind > 0 && t.blind(found.blind)].filter(Boolean).join(' ');
  return (
    <>
      <p className="help">{t.help}</p>
      <form className="side-list" onSubmit={search}>
        <TextField label={t.find} value={find} onChange={(text) => set({ find: text })} />
        <CheckField checked={whole} onChange={(on) => set({ whole: on })}>{t.whole}</CheckField>
        <button type="submit" className="plain" disabled={!find.trim() || ask !== null}>{t.mark}</button>
      </form>
      <fieldset className="field side-list" disabled={ask !== null}>
        <legend>{t.known}</legend>
        {(['email', 'number', 'link'] as const).map((kind) => <button key={kind} type="button" className="plain" onClick={() => set({ ask: { kind }, found: null })}>{t[kind]}</button>)}
      </fieldset>
      <p className="help" role="status">{ask ? t.searching : result}</p>
      <div className="side-list"><button type="button" className="plain" onClick={() => set(markPage(options, facts))}>{t.page}</button></div>
      {marks.length > 0 && <p className="help">{t.marked(marks.length, formatPages([...new Set(marks.map((mark) => mark.page))]))}</p>}
      <RadioField label={t.box} value={color} onChange={(value) => set({ color: value })} options={[{ value: '#000000', text: t.black }, { value: '#ffffff', text: t.white }]} />
      <div className="field"><CheckField checked={keepBookmarks} onChange={(on) => set({ keepBookmarks: on })} help={t.bookmarksHelp}>{t.bookmarks}</CheckField></div>
      <p className="help">{t.also}</p>
    </>
  );
}
