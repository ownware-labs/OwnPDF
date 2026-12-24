import type { MatView } from '../core/session.ts';
import type { Words } from '../i18n/words.ts';
import { Glyph, type GlyphName } from './glyphs.tsx';

export function ToolHead({ t, title, count, views, view, canSort, addLabel, busy, onView, onSort, onAdd, onCamera = null }: {
  t: Words; title: string; count: string | null; views: MatView[]; view: MatView; canSort: boolean; addLabel: string | null; busy: boolean;
  onView: (view: MatView) => void; onSort: () => void; onAdd: () => void; onCamera?: (() => void) | null;
}) {
  return (
    <div className="bar">
      <h1 tabIndex={-1}>{title}</h1>
      {count && <p className="count" role="status">{count}</p>}
      {count && (
        <div className="bar-end" inert={busy}>
          {views.length > 1 && (
            <div className="seg" role="group" aria-label={t.view}>
              {views.map((name) => <button key={name} type="button" aria-pressed={view === name} onClick={() => onView(name)}>{name === 'files' ? t.files : t.pages}</button>)}
            </div>
          )}
          {canSort && <button type="button" className="plain" onClick={onSort}>{t.sort}</button>}
          {onCamera && <button type="button" className="plain" onClick={onCamera}>{t.camera.open}</button>}
          {addLabel && <button type="button" className="plain" onClick={onAdd}>{addLabel}</button>}
        </div>
      )}
    </div>
  );
}

export type PageAct = 'all' | 'none' | 'earlier' | 'later' | 'left' | 'right' | 'copy' | 'remove' | 'reset';
const ARRANGE: [PageAct, GlyphName, keyof Words][] = [
  ['earlier', 'left', 'moveEarlier'], ['later', 'right', 'moveLater'], ['left', 'turnLeft', 'turnLeft'], ['right', 'turnRight', 'turnRight'], ['copy', 'copy', 'copy'], ['remove', 'close', 'remove'],
];

/** Works on the selected pages. It stays in view while the user scrolls a long file. */
export function PageBar({ t, picked, arrange, onAct }: { t: Words; picked: number; arrange: boolean; onAct: (act: PageAct) => void }) {
  return (
    <div className="page-bar">
      <span role="status">{t.picked(picked)}</span>
      <button type="button" onClick={() => onAct('all')}>{t.pickAll}</button>
      <button type="button" disabled={!picked} onClick={() => onAct('none')}>{t.pickNone}</button>
      {arrange && (
        <span className="group-acts">
          {ARRANGE.map(([act, glyph, word]) => <button key={act} type="button" className="square" disabled={!picked} aria-label={t[word] as string} title={t[word] as string} onClick={() => onAct(act)}><Glyph name={glyph} /></button>)}
          <button type="button" className="with-text" onClick={() => onAct('reset')}><Glyph name="undo" /><span>{t.undoPages}</span></button>
        </span>
      )}
    </div>
  );
}
