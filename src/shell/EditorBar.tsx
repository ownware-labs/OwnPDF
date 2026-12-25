import type { FormEvent, ReactNode } from 'react';
import type { Lang, MarkTool } from '../core/tool.ts';
import { EDITOR_WORDS } from '../i18n/editor.ts';
import { READER_WORDS } from '../i18n/reader.ts';
import { Glyph, type GlyphName } from './glyphs.tsx';

export const Square = ({ glyph, label, disabled, pressed, onClick }: { glyph: GlyphName; label: string; disabled?: boolean; pressed?: boolean; onClick: () => void }) => (
  <button type="button" className="square" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}><Glyph name={glyph} /></button>
);

/** Turns the pages and changes the size of the page. Tools with their own buttons put them in "children". */
export function EditorBar({ lang, page, pages, zoom, canOut, canIn, onPage, onZoom, children }: {
  lang: Lang; page: number; pages: number; zoom: number; canOut: boolean; canIn: boolean; onPage: (page: number) => void; onZoom: (by: -1 | 1) => void; children?: ReactNode;
}) {
  const t = READER_WORDS[lang];
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const wanted = Math.round(Number(new FormData(event.currentTarget).get('page')));
    if (wanted >= 1 && wanted <= pages) onPage(wanted);
  };
  return (
    <div className="page-bar reader-bar" role="toolbar" aria-label={EDITOR_WORDS[lang].editor}>
      {children}
      {pages > 1 && (
        <span className="group-acts">
          <Square glyph="left" label={t.previous} disabled={page <= 1} onClick={() => onPage(page - 1)} />
          <form onSubmit={submit}><label><span className="sr">{t.page}</span><input key={page} name="page" type="text" inputMode="numeric" defaultValue={page} size={3} autoComplete="off" /></label> / {pages}</form>
          <Square glyph="right" label={t.next} disabled={page >= pages} onClick={() => onPage(page + 1)} />
        </span>
      )}
      <span className="group-acts">
        <Square glyph="minus" label={t.zoomOut} disabled={!canOut} onClick={() => onZoom(-1)} />
        <span className="zoom">{Math.round(zoom * 100)}%</span>
        <Square glyph="plus" label={t.zoomIn} disabled={!canIn} onClick={() => onZoom(1)} />
      </span>
    </div>
  );
}

const PLACE = 'place-';
/** A place has the picture of what belongs into it. */
const glyphOf = (tool: MarkTool): GlyphName => (tool === 'place-check' ? 'field-check' : tool === 'place-text' ? 'field-text' : (tool.startsWith(PLACE) ? tool.slice(PLACE.length) : tool) as GlyphName);
const SHOWS_NAME = new Set<MarkTool>(['text', 'words', 'area', 'signature', 'initials', 'field-text', 'field-check', 'field-radio', 'field-choice']);

/** The tools that put something on the page. */
export function Palette({ lang, tools, armed, onTool }: { lang: Lang; tools: MarkTool[]; armed: MarkTool | null; onTool: (tool: MarkTool) => void }) {
  const t = EDITOR_WORDS[lang];
  return (
    <span className="group-acts palette">
      {tools.map((tool) => (SHOWS_NAME.has(tool) || tool.startsWith(PLACE)
        ? <button key={tool} type="button" className="named" aria-pressed={armed === tool} onClick={() => onTool(tool)}><Glyph name={glyphOf(tool)} /><span>{t.tools[tool]}</span></button>
        : <Square key={tool} glyph={glyphOf(tool)} label={t.tools[tool]} pressed={armed === tool} onClick={() => onTool(tool)} />))}
    </span>
  );
}

export type EditAct = 'undo' | 'redo' | 'copy' | 'remove';
/** Shows the acts that "can" names. */
export const EditActs = ({ lang, can, onAct }: { lang: Lang; can: Partial<Record<EditAct, boolean>>; onAct: (act: EditAct) => void }) => {
  const t = EDITOR_WORDS[lang];
  const acts: [EditAct, GlyphName][] = [['undo', 'undo'], ['redo', 'redo'], ['copy', 'copy'], ['remove', 'bin']];
  return <span className="group-acts">{acts.filter(([act]) => act in can).map(([act, glyph]) => <Square key={act} glyph={glyph} label={t[act]} disabled={!can[act]} onClick={() => onAct(act)} />)}</span>;
};
