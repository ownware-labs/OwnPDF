import type { SealOptions } from '../../core/sign/options.ts';
import { CheckField, SelectField, TextField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import { words } from './words.ts';

const NEW = '';

export function Panel({ options, set, lang, pickCertificate }: PanelProps<SealOptions>) {
  const t = words[lang];
  const { certificate, facts, field, shown, date, reason, location } = options;
  // A field can have any name, also an empty one, so the list works with numbers.
  const places = [...(facts?.onlyFields ? [] : [{ value: NEW, text: t.fresh }]), ...(facts?.fields ?? []).map(({ name }, i) => ({ value: String(i), text: t.field(name) }))];
  const now = field === null ? NEW : String(facts?.fields.findIndex(({ name }) => name === field));
  const choose = (value: string) => {
    const next = value === NEW ? null : facts!.fields[Number(value)]!;
    set({ field: next?.name ?? null, ...(next && { page: next.page }) });
  };
  return (
    <>
      <p className="help">{t.help}</p>
      <div className="field side-list" role="group" aria-label={t.certificate}>
        {certificate && (
          <div className="certificate">
            <strong>{certificate.name}</strong>
            <p className="help">{certificate.ownMade ? t.own : t.from(certificate.issuer)}</p>
            <p className="help">{t.until(certificate.to.slice(0, 10))}</p>
          </div>
        )}
        <button type="button" className="plain" onClick={() => pickCertificate((next) => set({ certificate: next }))}>{certificate ? t.other : t.choose}</button>
      </div>
      {facts && facts.signed > 0 && !facts.stop && <p className="help">{t.signed(facts.signed)}</p>}
      {facts && facts.fields.length > 0 && <SelectField label={t.place} value={now} options={places} onChange={choose} />}
      {field === null && <div className="field"><CheckField checked={shown} onChange={(on) => set({ shown: on })} help={t.shownHelp}>{t.shown}</CheckField></div>}
      {field === null && shown && <p className="help">{t.draw}</p>}
      {(field !== null || shown) && <div className="field"><CheckField checked={date} onChange={(on) => set({ date: on })}>{t.date}</CheckField></div>}
      <TextField label={t.reason} value={reason} onChange={(value) => set({ reason: value })} />
      <TextField label={t.location} value={location} onChange={(value) => set({ location: value })} />
      <p className="help">{t.last}</p>
    </>
  );
}
