import { useId, useState, type ReactNode } from 'react';
import type { Spot } from '../core/placing.ts';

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

export function PasswordField({ label, value, onChange, hint }: { label: string; value: string; onChange: (value: string) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="password" value={value} autoComplete="new-password" aria-describedby={hint && `${id}-help`} onChange={(event) => onChange(event.target.value)} />
      {hint && <p id={`${id}-help`} className="help">{hint}</p>}
    </div>
  );
}

export function AreaField({ label, value, onChange, rows = 3, placeholder, hint }: { label: string; value: string; onChange: (value: string) => void; rows?: number; placeholder?: string; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} rows={rows} value={value} placeholder={placeholder} aria-describedby={hint && `${id}-help`} onChange={(event) => onChange(event.target.value)} />
      {hint && <p id={`${id}-help`} className="help">{hint}</p>}
    </div>
  );
}

/** Keeps the text while the user types, so "0." or an empty field is possible. An empty field counts as zero. */
export function NumberField({ label, value, onChange, decimal, min = decimal ? 0.1 : 1 }: { label: string; value: number; onChange: (value: number) => void; decimal?: boolean; min?: number }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="number" min={min} step={decimal ? 'any' : 1} inputMode={decimal ? 'decimal' : 'numeric'} value={Number(text) === value ? text : String(value)}
        onChange={(event) => { setText(event.target.value); onChange(event.target.value === '' ? 0 : Number(event.target.value)); }} />
    </div>
  );
}

export function RangeField({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}<output>{value}{unit}</output></label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label><input id={id} type="color" value={value} onChange={(event) => onChange(event.target.value)} /></div>;
}

/** A small page with a button at each place. */
export function SpotField({ label, value, names, rows, onChange }: { label: string; value: Spot; names: Record<Spot, string>; rows: ('t' | 'm' | 'b')[]; onChange: (spot: Spot) => void }) {
  const name = useId();
  return (
    <fieldset className="field spots">
      <legend>{label}</legend>
      <div>
        {rows.flatMap((row) => (['l', 'c', 'r'] as const).map((column) => `${row}${column}` as Spot)).map((spot) => (
          <label key={spot} title={names[spot]}><input type="radio" name={name} checked={value === spot} aria-label={names[spot]} onChange={() => onChange(spot)} /><i /></label>
        ))}
      </div>
    </fieldset>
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
