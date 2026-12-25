import { changeSettings } from '../../core/editing.ts';
import { copyToPages, selectedMark } from '../../core/marks.ts';
import { activePerson, addPerson, dressed, forPerson, nameOf, removePerson, renamePerson, shiftPerson, type AskOptions } from '../../core/request/ask.ts';
import { MAX_PEOPLE, personColor } from '../../core/request/request.ts';
import { EDITOR_WORDS } from '../../i18n/editor.ts';
import { REQUEST_WORDS, askWords } from '../../i18n/request.ts';
import { Square } from '../../shell/EditorBar.tsx';
import { AreaField, CheckField, SelectField, TextField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';

export function Panel({ options, set, lang, docs }: PanelProps<AskOptions>) {
  const [t, w, words] = [EDITOR_WORDS[lang], REQUEST_WORDS[lang], askWords(lang)];
  const { people, ordered, message, drawing } = options;
  const pages = docs[0]?.pages ?? [];
  const active = activePerson(options);
  const mark = selectedMark(drawing);
  const place = mark?.kind === 'place' ? mark : null;
  return (
    <>
      <fieldset className="field people">
        <legend>{w.people}</legend>
        <ol>
          {people.map(({ id, name }, i) => {
            const who = nameOf(people, id, words);
            return (
              <li key={id} data-active={id === active || undefined}>
                <label className="person-dot" title={w.placesFor(who)}><input type="radio" name="person" checked={id === active} aria-label={w.placesFor(who)} onChange={() => set(forPerson(options, id))} /><i style={{ background: personColor(people, id) }} /></label>
                <input type="text" value={name} placeholder={words.person(i + 1)} aria-label={w.name(i + 1)} autoComplete="off" spellCheck={false} onChange={(event) => set(renamePerson(options, id, event.target.value))} />
                {people.length > 1 && (
                  <span className="person-acts">
                    {ordered && <Square glyph="up" label={w.earlier(who)} disabled={i === 0} onClick={() => set(shiftPerson(options, id, -1))} />}
                    {ordered && <Square glyph="down" label={w.later(who)} disabled={i === people.length - 1} onClick={() => set(shiftPerson(options, id, 1))} />}
                    <Square glyph="close" label={w.remove(who)} onClick={() => set(removePerson(options, id))} />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <button type="button" className="plain" disabled={people.length >= MAX_PEOPLE} onClick={() => set(addPerson(options))}>{w.add}</button>
      </fieldset>
      {!place && <p className="help">{w.how}</p>}
      {place && (
        <div className="place-settings" key={place.id}>
          <h3>{dressed(place, people, words).text}</h3>
          {people.length > 1 && <SelectField label={w.who} value={place.person} options={people.map(({ id }) => ({ value: id, text: nameOf(people, id, words) }))} onChange={(person) => set(changeSettings(options, { person }))} />}
          {(place.want === 'text' || place.want === 'check') && <TextField label={w.label} value={place.label} hint={w.labelHint} onChange={(label) => set(changeSettings(options, { label }))} />}
          {place.want !== 'signature' && <div className="field"><CheckField checked={place.required} onChange={(required) => set(changeSettings(options, { required }))}>{w.required}</CheckField></div>}
          {pages.length > 1 && <button type="button" className="plain" onClick={() => set({ drawing: copyToPages(drawing, place.id, pages) })}>{t.everyPage}</button>}
        </div>
      )}
      {people.length > 1 && <div className="field"><CheckField checked={ordered} onChange={(on) => set({ ordered: on })}>{w.ordered}</CheckField></div>}
      <AreaField label={w.message} value={message} onChange={(text) => set({ message: text })} />
      <p className="help">{w.limits}</p>
    </>
  );
}
