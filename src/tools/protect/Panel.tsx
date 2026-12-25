import { CheckField, PasswordField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import type { ProtectOptions } from './tool.ts';
import { words } from './words.ts';

export function Panel({ options, set, lang, step }: PanelProps<ProtectOptions>) {
  const t = words[lang];
  return (
    <>
      <div className="field"><CheckField checked={options.ask} onChange={(ask) => set({ ask })}>{t.ask}</CheckField></div>
      {step && <p className="help">{t.later}</p>}
      {options.ask && !step && (
        <>
          <PasswordField label={t.password} value={options.password} onChange={(password) => set({ password })} />
          <PasswordField label={t.repeat} value={options.repeat} onChange={(repeat) => set({ repeat })} hint={t.keep} />
        </>
      )}
      <div className="field"><CheckField checked={options.limit} onChange={(limit) => set({ limit })} help={t.limitHelp}>{t.limit}</CheckField></div>
      {options.limit && (
        <>
          {!step && <PasswordField label={t.owner} value={options.owner} onChange={(owner) => set({ owner })} />}
          <div className="field">
            <CheckField checked={options.print} onChange={(print) => set({ print })}>{t.print}</CheckField>
            <CheckField checked={options.copy} onChange={(copy) => set({ copy })}>{t.copy}</CheckField>
            <CheckField checked={options.change} onChange={(change) => set({ change })}>{t.change}</CheckField>
          </div>
          <p className="help">{t.weak}</p>
        </>
      )}
    </>
  );
}
