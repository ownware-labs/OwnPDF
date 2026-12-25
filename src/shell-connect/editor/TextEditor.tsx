import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { BlockEdit, TextBlock } from '../../core/edit/blocks.ts';
import { changeBlock, choose, chosenEdit, editOf, editsOn, isChanged, patched, redoEdit, undoEdit, type EditPatch, type Said, type TextEditOptions } from '../../core/edit/options.ts';
import type { Unit } from '../../core/marks.ts';
import { view } from '../../engines/viewClient.ts';
import { EDITOR_WORDS } from '../../i18n/editor.ts';
import { blockPlace, blockStyle, layersOf } from '../../shell/blockStyle.ts';
import { EditActs, type EditAct } from '../../shell/EditorBar.tsx';
import { PageThumb } from '../PageThumb.tsx';
import { letterGap } from './letterGap.ts';
import type { EditorProps } from './props.ts';
import { Stage, follow, pointOn } from './Stage.tsx';
import { usePreview } from './usePreview.ts';

const STEPS: Record<string, Unit> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** The name of a text for a screen reader does not need all of its words. */
const SHORT = 80;
type Update = (patch: Partial<TextEditOptions>) => void;

/** Changes the texts of the document in their place. */
export function TextEditor({ lang, doc, options, set }: EditorProps<TextEditOptions>) {
  const { page, chosen, typing, past, future } = options;
  const facts = doc.pages[page - 1]!;
  // One press can end the typing in one text and start it in another. Each change starts from the newest state.
  const latest = useRef(options);
  useEffect(() => { latest.current = options; }, [options]);
  const update: Update = (patch) => {
    latest.current = { ...latest.current, ...patch };
    set(patch);
  };
  const act = (name: EditAct) => {
    if (name === 'undo') update(undoEdit(latest.current));
    else if (name === 'redo') update(redoEdit(latest.current));
    else update({ ...changeBlock(latest.current, { text: '' }, facts), typing: false });
  };
  const keys = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
      event.preventDefault();
      act(key === 'y' || event.shiftKey ? 'redo' : 'undo');
    }
  };
  const edit = chosenEdit(options);
  return (
    <div className="editor" onKeyDown={keys}>
      <Stage lang={lang} doc={doc} page={page} onPage={(next) => update({ ...choose(null), page: next })}
        bar={<EditActs lang={lang} onAct={act} can={{ undo: past.length > 0, redo: future.length > 0, remove: edit !== null && edit.text !== '' }} />}>
        {(scale) => <PageTexts key={page} {...{ lang, doc, options, scale, typing }} chosen={chosen?.page === page ? chosen.block.id : null} read={() => latest.current} update={update} onRemove={() => act('remove')} />}
      </Stage>
    </div>
  );
}

function PageTexts({ lang, doc, options, scale, chosen, typing, read, update, onRemove }: {
  lang: EditorProps<object>['lang']; doc: EditorProps<object>['doc']; options: TextEditOptions; scale: number; chosen: string | null; typing: boolean; read: () => TextEditOptions; update: Update; onRemove: () => void;
}) {
  const t = EDITOR_WORDS[lang];
  const { page, edits } = options;
  const facts = doc.pages[page - 1]!;
  const surface = useRef<HTMLDivElement>(null);
  const [blocks, setBlocks] = useState<TextBlock[]>([]);
  const show = useEffectEvent((found: TextBlock[]) => {
    setBlocks(found);
    update({ blank: found.length ? null : page });
  });
  useEffect(() => {
    let live = true;
    void view.blocks(doc.id, page).catch(() => []).then((found) => { if (live) show(found); });
    return () => { live = false; };
  }, [doc.id, page]);

  // A text that the pointer moves is not changed before the pointer goes up.
  const [ghost, setGhost] = useState<BlockEdit | null>(null);
  // Where the pointer went down, to put the cursor there.
  const [spot, setSpot] = useState<Unit | null>(null);
  const own = useMemo(() => editsOn(edits, page), [edits, page]);
  const { pictures, drawn } = usePreview(doc, page, own, (typing && chosen !== null) || ghost !== null, (said: Said[]) => update({ said: [...read().said.filter((entry) => entry.page !== page), ...said] }));
  const seen = pictures.findLast((picture) => picture.drawn)?.edits ?? [];

  const change = (patch: EditPatch) => update(changeBlock(read(), patch, facts));
  const press = (event: PointerEvent, block: TextBlock) => {
    event.stopPropagation();
    const target = event.currentTarget as HTMLElement;
    const [x, y] = pointOn(surface.current!, event, scale);
    const old = editOf(read().edits, page, block);
    let next: BlockEdit | null = null;
    follow(event, (point) => {
      const [px, py] = pointOn(surface.current!, point, scale);
      if (!next && Math.hypot(px - x, py - y) * scale < 4) return;
      next = patched(old, { dx: old.dx + px - x, dy: old.dy + py - y }, facts);
      setGhost(next);
    }, (done) => {
      setGhost(null);
      if (!done) return;
      update(choose({ page, block }, !next));
      if (next) {
        change({ dx: next.dx, dy: next.dy });
        target.focus({ preventScroll: true });
      } else setSpot([event.clientX, event.clientY]);
    });
  };
  const keys = (event: KeyboardEvent, block: TextBlock) => {
    const step = STEPS[event.key];
    const { dx, dy } = editOf(read().edits, page, block);
    if (step) {
      const by = event.shiftKey ? 10 : 1;
      change({ dx: dx + step[0] * by, dy: dy + step[1] * by });
    } else if (event.key === 'Enter' || event.key === ' ') {
      setSpot(null);
      update(choose({ page, block }, true));
    } else if (event.key === 'Delete' || event.key === 'Backspace') onRemove();
    else if (event.key === 'Escape') update(choose(null));
    else return;
    event.preventDefault();
  };
  const endTyping = (block: TextBlock, isKey: boolean) => {
    const { chosen: now, typing: still } = read();
    if (still && now?.page === page && now.block.id === block.id) update(choose(now));
    if (isKey) requestAnimationFrame(() => surface.current?.querySelector<HTMLElement>(`[data-text="${block.id}"]`)?.focus({ preventScroll: true }));
  };

  const parts = blocks.map((block) => {
    const now = ghost?.block.id === block.id ? ghost : editOf(edits, page, block);
    const picture = seen.find((edit) => edit.block.id === block.id) ?? null;
    const isTyped = typing && chosen === block.id;
    const isSeen = !isTyped && (picture ? JSON.stringify(picture) === JSON.stringify(now) : !isChanged(now));
    return { block, now, picture, isTyped, isSeen };
  });
  const layers = layersOf(parts.map(({ now }) => now));
  return (
    <>
      {pictures.map(({ id }) => <PageThumb key={id} fileId={id} page={1} width={facts.width * scale} onReady={() => drawn(id)} />)}
      <div className="surface" ref={surface} onPointerDown={(event) => { if (!(event.target instanceof HTMLTextAreaElement)) update(choose(null)); }}>
        {parts.filter(({ isSeen }) => !isSeen).map(({ block, picture }) => (picture
          ? <div key={`c${block.id}`} className="text-block cover" style={{ ...blockStyle(picture, scale, letterGap(block)), background: block.ground }}>{picture.text}</div>
          : <div key={`c${block.id}`} className="text-block" style={{ left: (block.x - 1) * scale, top: block.y * scale, width: (block.right - block.x + 2) * scale, height: (block.bottom - block.y) * scale, background: block.ground }} />))}
        {parts.map(({ block, now, isTyped, isSeen }) => (isTyped
          ? <Typing key={block.id} layer={parts.length + 1} label={t.writeHere} edit={now} scale={scale} spot={spot} onText={(text) => change({ text })} onEnd={(isKey) => endTyping(block, isKey)} />
          : (
            <div key={block.id} data-text={block.id} className={isSeen ? 'text-block seen' : 'text-block'} role="button" tabIndex={0} aria-pressed={chosen === block.id}
              aria-label={now.text ? t.mark(t.tools.text, now.text.slice(0, SHORT)) : `${t.removed}: ${block.text.slice(0, SHORT)}`}
              style={{ ...(isChanged(now) && now.text ? blockStyle(now, scale, letterGap(block)) : blockPlace(now, scale)), zIndex: layers.get(block.id) }}
              onPointerDown={(event) => press(event, block)} onKeyDown={(event) => keys(event, block)} onFocus={() => { if (read().chosen?.block.id !== block.id || read().chosen?.page !== page) update(choose({ page, block })); }}>
              {isChanged(now) && now.text}
            </div>
          )))}
      </div>
    </>
  );
}

/** The text on the page as a field. It grows with its text. */
function Typing({ edit, scale, layer, label, spot, onText, onEnd }: { edit: BlockEdit; scale: number; layer: number; label: string; spot: Unit | null; onText: (text: string) => void; onEnd: (isKey: boolean) => void }) {
  const area = useRef<HTMLTextAreaElement>(null);
  // A field does not grow to the side with its text, so it takes the whole place.
  const { maxWidth, ...rest } = blockStyle(edit, scale, letterGap(edit.block));
  const style = maxWidth === undefined ? rest : { ...rest, width: maxWidth };
  useLayoutEffect(() => {
    const element = area.current!;
    element.style.height = '0';
    element.style.height = `${element.scrollHeight}px`;
  }, [edit, scale]);
  const start = useEffectEvent(() => {
    const element = area.current!;
    element.focus({ preventScroll: true });
    const found = spot && document.caretPositionFromPoint?.(...spot);
    const at = found && found.offsetNode === element ? found.offset : element.value.length;
    element.setSelectionRange(at, at);
  });
  useEffect(() => start(), []);
  return (
    <textarea ref={area} className="typing text-typing" aria-label={label} placeholder={label} rows={1} value={edit.text} spellCheck={false} style={{ ...style, zIndex: layer }}
      onPointerDown={(event) => event.stopPropagation()} onChange={(event) => onText(event.target.value)} onBlur={() => onEnd(false)}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onEnd(true); } }} />
  );
}
