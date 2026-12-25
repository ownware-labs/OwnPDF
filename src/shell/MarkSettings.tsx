import { changeSettings, groupOf, toolGroup, type EditState } from '../core/editing.ts';
import { copyToPages, selectedMark, type Mark, type MarkPatch } from '../core/marks.ts';
import type { Lang } from '../core/tool.ts';
import type { PageFacts } from '../core/types.ts';
import { EDITOR_WORDS } from '../i18n/editor.ts';
import { MARK_WORDS } from '../i18n/marks.ts';
import { AreaField, CheckField, ColorField, NumberField, RangeField, SelectField, TextField } from './fields.tsx';
import { TextStyle } from './MarkFields.tsx';

/** What a mark is called on the screen, and in a screen reader. */
export function markName(lang: Lang, mark: Mark): string {
  const t = EDITOR_WORDS[lang];
  switch (mark.kind) {
    case 'text': return t.mark(t.tools.text, mark.text);
    case 'note': return t.mark(t.tools.note, mark.text);
    case 'ink': return t.tools.draw;
    case 'picture': return t.tools.picture;
    case 'shape': return mark.shape === 'area' ? t.marked : t.tools[mark.shape];
    case 'field': return t.mark(t.tools[`field-${mark.field}`], mark.name);
    case 'place': return mark.text;
  }
}

/** The settings of the selected mark, or of the tool that is ready. */
export function MarkSettings({ lang, state, pages, set }: { lang: Lang; state: EditState; pages: PageFacts[]; set: (patch: Partial<EditState>) => void }) {
  const [t, m] = [EDITOR_WORDS[lang], MARK_WORDS[lang]];
  const mark = selectedMark(state.drawing);
  const group = mark ? groupOf(mark) : state.armed && toolGroup(state.armed);
  if (!group) return <p className="help">{t.start}</p>;
  const now = { ...state.styles[group], ...mark } as Required<MarkPatch>;
  const change = (patch: MarkPatch) => set(changeSettings(state, patch));
  const strength = <RangeField label={m.opacity} value={Math.round(now.opacity * 100)} min={10} max={100} step={5} unit="%" onChange={(value) => change({ opacity: value / 100 })} />;
  const angle = <RangeField label={m.angle} value={now.angle} min={-180} max={180} step={5} unit="°" onChange={(value) => change({ angle: value })} />;
  const color = <ColorField label={m.color} value={now.color} onChange={(value) => change({ color: value })} />;
  const line = <NumberField label={t.line} value={now.line} decimal onChange={(value) => { if (value > 0) change({ line: Math.min(value, 60) }); }} />;
  return (
    <div key={mark?.id ?? state.armed}>
      <p className="help">{mark ? `${t.selected}: ${markName(lang, mark)}` : t.place}</p>
      {group === 'text' && (
        <>
          <TextStyle t={m} style={now} set={(patch) => { if (patch.size === undefined || patch.size >= 1) change(patch.size === undefined ? patch : { size: Math.min(patch.size, 400) }); }} />
          <SelectField label={m.align} value={now.align} onChange={(align) => change({ align })} options={(['left', 'center', 'right'] as const).map((value) => ({ value, text: m.aligns[value] }))} />
          {strength}{angle}
        </>
      )}
      {group === 'shape' && (
        <>
          <div className="pair">{line}{color}</div>
          {(!mark || (mark.kind === 'shape' && (mark.shape === 'rect' || mark.shape === 'ellipse'))) && (state.armed === null || state.armed === 'rect' || state.armed === 'ellipse') && (
            <>
              <div className="field"><CheckField checked={now.fill !== null} onChange={(on) => change({ fill: on ? '#ffffff' : null })}>{t.fill}</CheckField></div>
              {now.fill !== null && <ColorField label={t.fillColor} value={now.fill} onChange={(fill) => change({ fill })} />}
            </>
          )}
          {strength}
        </>
      )}
      {group === 'highlight' && <>{color}{strength}</>}
      {group === 'ink' && <><div className="pair">{line}{color}</div>{strength}</>}
      {group === 'picture' && <><div className="field"><CheckField checked={now.multiply} onChange={(multiply) => change({ multiply })}>{t.clearWhite}</CheckField></div>{strength}{angle}</>}
      {group === 'note' && <>{mark && <AreaField label={t.note} value={now.text} hint={t.noteHelp} onChange={(text) => change({ text })} />}{color}</>}
      {mark?.kind === 'field' && (
        <>
          <TextField label={t.fieldName} value={mark.name} onChange={(name) => change({ name })} />
          {(mark.field === 'radio' || mark.field === 'choice') && <AreaField label={t.choices} value={mark.options.join('\n')} hint={t.choicesHelp} rows={4} onChange={(text) => change({ options: text.split('\n') })} />}
          <div className="field">
            {mark.field === 'text' && <CheckField checked={mark.multiline} onChange={(multiline) => change({ multiline })}>{t.multiline}</CheckField>}
            <CheckField checked={mark.required} onChange={(required) => change({ required })}>{t.required}</CheckField>
          </div>
        </>
      )}
      {mark && mark.kind !== 'field' && pages.length > 1 && (
        <div className="stack-buttons"><button type="button" className="plain" onClick={() => set({ drawing: copyToPages(state.drawing, mark.id, pages) })}>{t.everyPage}</button></div>
      )}
    </div>
  );
}
