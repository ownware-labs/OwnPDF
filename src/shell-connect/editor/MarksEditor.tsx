import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { drawnMark, placeMark, placePicture, placeSignature, stopTyping, type EditState } from '../../core/editing.ts';
import {
  LINE_HEIGHT, changeMark, copyMark, moveBox, redo, removeMark, replaceMark, resizeMark, selectMark, selectedMark, undo, type Mark, type NewMark, type Signature, type TextMark, type Unit,
} from '../../core/marks.ts';
import type { MarkTool } from '../../core/tool.ts';
import { EDITOR_WORDS } from '../../i18n/editor.ts';
import { HTML_LANG } from '../../i18n/languages.ts';
import { EditActs, Palette, type EditAct } from '../../shell/EditorBar.tsx';
import { FONT_FAMILY, fontWeight } from '../../shell/markFonts.ts';
import { markName } from '../../shell/MarkSettings.tsx';
import { MarksLayer } from '../../shell/MarksLayer.tsx';
import type { EditorProps } from './props.ts';
import { SignatureDialog } from './SignatureDialog.tsx';
import { Stage, follow, pointOn } from './Stage.tsx';

const STEPS: Record<string, Unit> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const DRAFT = 'draft';
/** Small marks, such as lines, need a larger area to press. */
const GRIP = 5;

/** Finds the marks for a drag with the tool "words". It can wait for the text of the page. */
type Snap = (from: Unit, to: Unit) => NewMark[] | Promise<NewMark[]>;

export function MarksEditor({ lang, doc, options, set, tools, pickPicture, snap, dress }: EditorProps<EditState> & { tools: MarkTool[]; snap?: Snap; dress?: (mark: Mark) => Mark }) {
  const t = EDITOR_WORDS[lang];
  const { page, armed, typing, drawing } = options;
  const facts = doc.pages[page - 1]!;
  const sheet = useRef<HTMLDivElement>(null);
  // A mark that the pointer moves, or draws, is not part of the drawing before the pointer goes up.
  const [ghosts, setGhosts] = useState<Mark[]>([]);
  const setGhost = (mark: Mark | null) => setGhosts(mark ? [mark] : []);
  const [asking, setAsking] = useState<'signature' | 'initials' | null>(null);
  const [last, setLast] = useState<Partial<Record<'signature' | 'initials', Signature>>>({});
  // One press can cause several changes before the next drawing, such as "end typing" and "select". Each one starts from the newest state.
  const latest = useRef(options);
  useEffect(() => { latest.current = options; }, [options]);
  const update = (patch: Partial<EditState>) => {
    latest.current = { ...latest.current, ...patch };
    set(patch);
  };
  // A signature or picture comes from a window or a file, not from a press on the page. So its place can be out of view.
  const reveal = useRef(false);
  // A mark that came from the keyboard gets the focus, so that the arrow keys can move it at once.
  const enter = useRef(false);
  useEffect(() => {
    if (reveal.current) sheet.current?.querySelector('.frame .edge')?.scrollIntoView({ block: 'center', inline: 'nearest' });
    if (enter.current && !typing) sheet.current?.querySelector<SVGElement>(`[data-mark="${drawing.selected}"]`)?.focus();
    reveal.current = enter.current = false;
  }, [drawing, typing]);
  const updateInView = (patch: EditState) => {
    reveal.current = true;
    update(patch);
  };
  const rested = () => stopTyping(latest.current);
  const select = (id: string | null) => {
    const state = rested();
    update({ ...state, drawing: selectMark(state.drawing, id) });
  };

  const selected = selectedMark(drawing);
  const now = drawing.marks.filter((mark) => mark.page === page).map((mark) => ghosts.find((ghost) => ghost.id === mark.id) ?? mark);
  // "dress" adds what the look of a mark takes from other settings.
  const shown = [...now, ...ghosts.filter((ghost) => ghost.id.startsWith(DRAFT))].map((mark) => dress?.(mark) ?? mark);
  const framed = shown.find((mark) => mark.id === drawing.selected) ?? null;

  const words = () => ({ today: new Intl.DateTimeFormat(HTML_LANG[lang], { dateStyle: 'medium' }).format(new Date()), fields: t.fieldNames, option: t.option });
  const put = (points: Unit[]) => {
    const mark = drawnMark(latest.current, facts, points, words());
    if (mark) update(placeMark(latest.current, mark));
  };
  /** A click on a marked word selects the mark, so that it can be removed. */
  const putWords = async (from: Unit, to: Unit) => {
    const isClick = Math.hypot(to[0] - from[0], to[1] - from[1]) < 3;
    const known = isClick && latest.current.drawing.marks.findLast((mark) => mark.page === page && from[0] >= mark.x && from[0] <= mark.x + mark.width && from[1] >= mark.y && from[1] <= mark.y + mark.height);
    if (known) return sheet.current!.querySelector<SVGElement>(`[data-mark="${known.id}"]`)?.focus({ preventScroll: true });
    const marks = await snap!(from, to);
    update(placeMark(latest.current, ...marks));
  };
  const choose = (tool: MarkTool) => {
    const state = rested();
    if (tool === 'signature' || tool === 'initials') {
      update({ ...state, armed: null });
      return setAsking(tool);
    }
    if (tool === 'picture') {
      update({ ...state, armed: null });
      return pickPicture((picture) => updateInView(placePicture(latest.current, doc.pages[latest.current.page - 1]!, picture)));
    }
    update({ ...state, armed: armed === tool ? null : tool, drawing: selectMark(state.drawing, null) });
  };
  const act = (name: EditAct) => {
    const state = rested();
    const id = state.drawing.selected;
    if (name === 'undo' || name === 'redo') {
      const next = name === 'undo' ? undo(state.drawing) : redo(state.drawing);
      return update({ ...state, drawing: next });
    }
    if (id) update({ ...state, drawing: name === 'copy' ? copyMark(state.drawing, id, facts) : removeMark(state.drawing, id) });
  };

  const drawFrom = (event: PointerEvent, scale: number) => {
    const points: Unit[] = [pointOn(sheet.current!, event, scale)];
    const inside = ([x, y]: Unit): Unit => [Math.min(Math.max(x, 0), facts.width), Math.min(Math.max(y, 0), facts.height)];
    follow(event, (next) => {
      points.push(inside(pointOn(sheet.current!, next, scale)));
      if (armed === 'words') {
        const marks = snap!(points[0]!, points.at(-1)!);
        return setGhosts(Array.isArray(marks) ? marks.map((mark, i) => ({ ...mark, id: `${DRAFT}${i}` }) as Mark) : []);
      }
      const mark = drawnMark(latest.current, facts, points, words());
      setGhost(mark && mark.kind !== 'text' && mark.kind !== 'note' ? { ...mark, id: DRAFT } as Mark : null);
    }, (done) => {
      setGhost(null);
      if (done && armed === 'words') void putWords(points[0]!, points.at(-1)!);
      else if (done) put(points);
    });
  };
  const pressSheet = (event: PointerEvent, scale: number) => {
    if (event.target instanceof HTMLTextAreaElement) return;
    if (armed) return drawFrom(event, scale);
    select(null);
  };
  const change = (event: PointerEvent, mark: Mark, scale: number, next: (dx: number, dy: number) => Mark) => {
    event.stopPropagation();
    const [x, y] = pointOn(sheet.current!, event, scale);
    if (latest.current.typing !== mark.id) select(mark.id);
    let moved: Mark | null = null;
    follow(event, (point) => {
      const [px, py] = pointOn(sheet.current!, point, scale);
      if (!moved && Math.hypot(px - x, py - y) * scale < 3) return;
      moved = next(px - x, py - y);
      setGhost(moved);
    }, (done) => {
      setGhost(null);
      if (done && moved) update({ drawing: replaceMark(latest.current.drawing, moved) });
    });
  };
  const pressMark = (event: PointerEvent, mark: Mark, scale: number) => {
    if (armed) return;
    (event.currentTarget as SVGElement).focus({ preventScroll: true });
    change(event, mark, scale, (dx, dy) => moveBox(mark, dx, dy, facts));
  };
  const pressCorner = (event: PointerEvent, mark: Mark, scale: number) => {
    const turn = 'angle' in mark ? (mark.angle * Math.PI) / 180 : 0;
    change(event, mark, scale, (dx, dy) => resizeMark(mark, mark.width + dx * Math.cos(turn) - dy * Math.sin(turn), mark.height + dx * Math.sin(turn) + dy * Math.cos(turn), facts));
  };

  const keys = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
      event.preventDefault();
      return act(key === 'y' || event.shiftKey ? 'redo' : 'undo');
    }
    if (event.key === 'Escape') {
      select(null);
      return update({ armed: null });
    }
    if (!selected || !(event.target instanceof SVGElement)) return;
    const step = STEPS[event.key];
    if (step) {
      event.preventDefault();
      const by = event.shiftKey ? 10 : 1;
      const { x, y } = moveBox(selected, step[0] * by, step[1] * by, facts);
      update({ drawing: changeMark(latest.current.drawing, selected.id, { x, y }, 'move') });
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      act('remove');
    } else if (event.key === 'Enter' && selected.kind === 'text') {
      event.preventDefault();
      update({ typing: selected.id });
    }
  };

  const mark = (scale: number) => (entry: Mark, shape: ReactNode) => (
    <g className="mark" data-mark={entry.id} role="button" tabIndex={armed ? -1 : 0} aria-label={markName(lang, entry)} aria-pressed={entry.id === drawing.selected}
      onPointerDown={(event) => pressMark(event, entry, scale)} onDoubleClick={() => { if (entry.kind === 'text' && !armed) update({ typing: entry.id }); }}
      onFocus={() => { if (latest.current.drawing.selected !== entry.id && !entry.id.startsWith(DRAFT)) select(entry.id); }}>
      <rect className="grip" x={entry.x - GRIP} y={entry.y - GRIP} width={entry.width + 2 * GRIP} height={entry.height + 2 * GRIP}
        transform={'angle' in entry && entry.angle ? `rotate(${-entry.angle} ${entry.x + entry.width / 2} ${entry.y + entry.height / 2})` : undefined} />
      {entry.id !== typing && shape}
    </g>
  );
  // Text needs a pointer. With the keyboard, the search and the areas do the same work.
  const canPlace = armed !== null && armed !== 'words';
  const written = drawing.marks.find((entry): entry is TextMark => entry.id === typing && entry.kind === 'text' && entry.page === page);

  return (
    <div className="editor" onKeyDown={keys} data-armed={armed ?? undefined}>
      <Stage lang={lang} doc={doc} page={page} sheet={sheet} onPage={(next) => { select(null); update({ page: next }); }}
        bar={<><Palette lang={lang} tools={tools} armed={armed} onTool={choose} /><EditActs lang={lang} onAct={act} can={{ undo: drawing.past.length > 0, redo: drawing.future.length > 0, copy: selected !== null, remove: selected !== null }} /></>}>
        {(scale) => (
          <div className="surface" onPointerDown={(event) => pressSheet(event, scale)} role={canPlace ? 'button' : undefined} tabIndex={canPlace ? 0 : undefined} aria-label={canPlace ? `${t.tools[armed!]}. ${t.place}` : undefined}
            onKeyDown={(event) => { if (canPlace && event.key === 'Enter' && event.target === event.currentTarget) { event.preventDefault(); enter.current = true; put([[facts.width / 2, facts.height / 2]]); } }}>
            <MarksLayer marks={shown} page={facts} wrap={mark(scale)} />
            {framed && <Frame mark={framed} scale={scale} page={facts} onCorner={(event) => pressCorner(event, framed, scale)} />}
            {written && <Typing key={written.id} label={t.writeHere} mark={written} scale={scale} onText={(text) => update({ drawing: changeMark(latest.current.drawing, written.id, { text }, 'type') })} onEnd={() => { if (latest.current.typing === written.id) update(rested()); }} />}
          </div>
        )}
      </Stage>
      {asking && (
        <SignatureDialog lang={lang} kind={asking} last={last[asking] ?? null} pickPicture={pickPicture} onClose={() => setAsking(null)} onDone={(signature) => {
          setLast({ ...last, [asking]: signature });
          setAsking(null);
          updateInView(placeSignature(latest.current, facts, signature, asking === 'signature' ? 170 : 70));
        }} />
      )}
    </div>
  );
}

function Frame({ mark, scale, page, onCorner }: { mark: Mark; scale: number; page: { width: number; height: number }; onCorner: (event: PointerEvent) => void }) {
  const { x, y, width, height } = mark;
  const size = 14 / scale;
  return (
    <svg className="marks frame" viewBox={`0 0 ${page.width} ${page.height}`} aria-hidden="true">
      <g transform={'angle' in mark && mark.angle ? `rotate(${-mark.angle} ${x + width / 2} ${y + height / 2})` : undefined}>
        <rect className="edge" x={x - 2} y={y - 2} width={width + 4} height={height + 4} />
        {mark.kind !== 'note' && <rect className="corner" x={x + width + 2 - size / 2} y={y + height + 2 - size / 2} width={size} height={size} onPointerDown={onCorner} />}
      </g>
    </svg>
  );
}

/** Lies exactly over the text on the page, so the user types in place. */
function Typing({ mark, scale, label, onText, onEnd }: { mark: TextMark; scale: number; label: string; onText: (text: string) => void; onEnd: () => void }) {
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const element = area.current!;
    element.focus({ preventScroll: true });
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);
  const spare = mark.size;
  const left = { left: 0, center: spare / 2, right: spare }[mark.align];
  return (
    <textarea ref={area} className="typing" aria-label={label} placeholder={label} rows={mark.text.split('\n').length} value={mark.text} spellCheck={false}
      style={{
        left: (mark.x - left) * scale, top: mark.y * scale, width: (Math.max(mark.width, mark.text ? 0 : mark.size * 6) + spare) * scale, fontSize: mark.size * scale, lineHeight: LINE_HEIGHT,
        fontFamily: FONT_FAMILY[mark.font], fontWeight: fontWeight(mark.font, mark.bold), color: mark.color, textAlign: mark.align, rotate: `${-mark.angle}deg`,
      }}
      onChange={(event) => onText(event.target.value)} onBlur={onEnd} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onEnd(); } }} />
  );
}
