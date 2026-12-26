import { boxFor, boxFromMargins, marginsOf, withBox, type CropOptions, type Margins } from '../../core/cropping.ts';
import { NumberField, RadioField } from '../../shell/fields.tsx';
import type { PanelProps } from '../../shell/toolDef.ts';
import { words } from './words.ts';

const SIDES: (keyof Margins)[] = ['left', 'right', 'top', 'bottom'];

export function Panel({ options, set, lang, docs }: PanelProps<CropOptions>) {
  const t = words[lang];
  const page = docs[0]?.pages[options.page - 1];
  const margins = page && marginsOf(boxFor(options, options.page), page);
  return (
    <>
      <p className="help">{t.help}</p>
      {(docs[0]?.pages.length ?? 0) > 1 && <RadioField label={t.scope} value={options.all ? 'all' : 'one'} onChange={(scope) => set({ all: scope === 'all' })} options={[{ value: 'all', text: t.all }, { value: 'one', text: t.one }]} />}
      {page && margins && (
        <fieldset className="field">
          <legend>{t.cut}</legend>
          <div className="pair four">{SIDES.map((side) => <NumberField key={side} label={t.sides[side]} value={margins[side] || NaN} decimal min={0} onChange={(value) => set(withBox(options, boxFromMargins({ ...margins, [side]: Math.max(0, value || 0) }, page)))} />)}</div>
        </fieldset>
      )}
      <div className="stack-buttons"><button type="button" className="plain" onClick={() => set({ box: null, own: {} })}>{t.reset}</button></div>
    </>
  );
}
