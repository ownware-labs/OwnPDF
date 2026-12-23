import { useId, type ReactNode } from 'react';

export function TextField({ label, value, onChange, hint, error, inputMode, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; hint?: string; error?: string | null; inputMode?: 'numeric' | 'decimal'; placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" value={value} placeholder={placeholder} inputMode={inputMode} autoComplete="off" spellCheck={false}
        aria-invalid={error ? true : undefined} aria-describedby={hint || error ? `${id}-help` : undefined} onChange={(event) => onChange(event.target.value)} />
      {(hint || error) && <p id={`${id}-help`} className={error ? 'help bad' : 'help'}>{error || hint}</p>}
    </div>
  );
}

/** Keeps the text while the user types, so "0." or an empty field is possible. */
export function NumberField({ label, value, onChange, decimal }: { label: string; value: number; onChange: (value: number) => void; decimal?: boolean }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="number" min={decimal ? 0.1 : 1} step={decimal ? 'any' : 1} inputMode={decimal ? 'decimal' : 'numeric'} defaultValue={value}
        onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))} />
    </div>
  );
}

export function SelectField<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; text: string }[]; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(options[event.target.selectedIndex]!.value)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.text}</option>)}
      </select>
    </div>
  );
}

export function RadioField<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; text: string; help?: string }[]; onChange: (value: T) => void }) {
  const name = useId();
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      {options.map((option) => (
        <label key={option.value} className="check">
          <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} />
          <span>{option.text}{option.help && <small>{option.help}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}

export const CheckField = ({ checked, onChange, children, help }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode; help?: string }) => (
  <label className="check">
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    <span>{children}{help && <small>{help}</small>}</span>
  </label>
);
