import { asPerson, requestOf, signerOf, type AnswerOptions } from '../../core/request/answer.ts';
import { nextPeople, personColor } from '../../core/request/request.ts';
import { REQUEST_WORDS } from '../../i18n/request.ts';
import type { PanelProps } from '../../shell/toolDef.ts';

export function Panel({ options, set, lang, docs }: PanelProps<AnswerOptions>) {
  const w = REQUEST_WORDS[lang];
  const request = requestOf(docs[0]);
  if (!request) return null;
  const { people, message } = request;
  const signer = signerOf(request, options);
  const now = new Set(nextPeople(request).map(({ id }) => id));
  return (
    <>
      {message && <figure className="letter"><figcaption>{w.sender}</figcaption><blockquote>{message}</blockquote></figure>}
      <fieldset className="field people">
        <legend>{w.youAre}</legend>
        {people.map(({ id, name, signed }) => (
          <label key={id} className="check">
            <input type="radio" name="person" checked={id === signer} disabled={!now.has(id)} onChange={() => set(asPerson(options, id))} />
            <span><i className="dot" style={{ background: personColor(people, id) }} />{name}{!now.has(id) && <small>{signed ? w.signed(signed.slice(0, 10)) : w.waits}</small>}</span>
          </label>
        ))}
      </fieldset>
      {signer && (
        <>
          <p className="help">{w.fill}</p>
          <div className="stack-buttons"><button type="button" className="plain" disabled={!Object.keys(options.answers).length} onClick={() => set({ answers: {} })}>{w.clear}</button></div>
        </>
      )}
    </>
  );
}
