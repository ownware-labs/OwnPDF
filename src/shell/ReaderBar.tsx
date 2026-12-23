import type { FormEvent } from 'react';
import type { Lang } from '../core/tool.ts';
import { Glyph, type GlyphName } from './glyphs.tsx';
import { READER_WORDS } from '../i18n/reader.ts';

export interface ReaderState { page: number; pages: number; zoom: number; matches: { current: number; total: number } | null; canPrint: boolean; printing: number | null }
export type ReaderAct = 'previous' | 'next' | 'out' | 'in' | 'width' | 'turn' | 'print' | 'find-next' | 'find-previous';

export function ReaderBar({ lang, state, onAct, onPage, onFind }: { lang: Lang; state: ReaderState; onAct: (act: ReaderAct) => void; onPage: (page: number) => void; onFind: (text: string) => void }) {
  const t = READER_WORDS[lang];
  const Button = ({ act, glyph, label, disabled }: { act: ReaderAct; glyph: GlyphName; label: string; disabled?: boolean }) => (
    <button type="button" className="square" aria-label={label} title={label} disabled={disabled} onClick={() => onAct(act)}><Glyph name={glyph} /></button>
  );
  const submitPage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onPage(Number(new FormData(event.currentTarget).get('page')));
  };
  return (
    <div className="page-bar reader-bar" role="toolbar" aria-label={t.toolbar}>
      {Button({ act: 'previous', glyph: 'up', label: t.previous, disabled: state.page <= 1 })}
      {Button({ act: 'next', glyph: 'down', label: t.next, disabled: state.page >= state.pages })}
      <form onSubmit={submitPage}><label>{t.page} <input key={state.page} name="page" type="text" inputMode="numeric" defaultValue={state.page} size={3} autoComplete="off" /></label> / {state.pages}</form>
      {Button({ act: 'out', glyph: 'minus', label: t.zoomOut })}<span className="zoom">{Math.round(state.zoom * 100)}%</span>{Button({ act: 'in', glyph: 'plus', label: t.zoomIn })}
      <button type="button" onClick={() => onAct('width')}>{t.fitWidth}</button>
      {Button({ act: 'turn', glyph: 'turnRight', label: t.turn })}
      <form role="search" onSubmit={(event) => { event.preventDefault(); onAct('find-next'); }}>
        <input name="find" type="search" aria-label={t.find} placeholder={t.find} autoComplete="off" onChange={(event) => onFind(event.target.value)} />
        {state.matches && <span role="status" className="zoom">{state.matches.total ? `${state.matches.current} / ${state.matches.total}` : t.notFound}</span>}
        {state.matches !== null && state.matches.total > 1 && <>{Button({ act: 'find-previous', glyph: 'up', label: t.findPrevious })}{Button({ act: 'find-next', glyph: 'down', label: t.findNext })}</>}
      </form>
      <button type="button" disabled={!state.canPrint || state.printing !== null} title={state.canPrint ? undefined : t.noPrint} onClick={() => onAct('print')}>
        {state.printing === null ? t.print : t.preparing(state.printing)}
      </button>
      {!state.canPrint && <span className="zoom">{t.noPrint}</span>}
    </div>
  );
}
