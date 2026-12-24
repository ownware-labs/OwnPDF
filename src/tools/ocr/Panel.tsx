import type { OcrLanguage } from '../../core/ocr/words.ts';
import { CheckField, RadioField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import { languagesOf, type OcrOptions } from './tool.ts';
import { words } from './words.ts';

const LANGUAGES: OcrLanguage[] = ['eng', 'msa', 'chi_sim'];

export function Panel({ options, set, lang }: PanelProps<OcrOptions>) {
  const t = words[lang];
  const chosen = languagesOf(options, lang);
  return (
    <>
      <fieldset className="field">
        <legend>{t.languages}</legend>
        {LANGUAGES.map((language) => (
          <CheckField key={language} checked={chosen.includes(language)} onChange={(on) => set({ languages: on ? [...chosen, language] : chosen.filter((entry) => entry !== language) })}>{t[language]}</CheckField>
        ))}
        <p className="help">{t.languagesHelp}</p>
      </fieldset>
      <RadioField label={t.which} value={options.which} onChange={(which) => set({ which })}
        options={[{ value: 'scans', text: t.scans, help: t.scansHelp }, { value: 'all', text: t.all, help: t.allHelp }]} />
      <CheckField checked={options.turn} onChange={(turn) => set({ turn })} help={t.turnHelp}>{t.turn}</CheckField>
    </>
  );
}
