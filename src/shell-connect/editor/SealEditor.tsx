import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Box } from '../../core/geometry.ts';
import { moveBox } from '../../core/marks.ts';
import { drawnBox, lookOf, resizedBox, shownBox, usualBox, withFacts, type SealOptions } from '../../core/sign/options.ts';
import type { SignFacts } from '../../core/sign/places.ts';
import { readableTime, sealMarks } from '../../core/sign/seal.ts';
import { localTime } from '../../engines/clock.ts';
import { view } from '../../engines/viewClient.ts';
import { EDITOR_WORDS } from '../../i18n/editor.ts';
import { Square } from '../../shell/EditorBar.tsx';
import { Glyph } from '../../shell/glyphs.tsx';
import { MarksLayer } from '../../shell/MarksLayer.tsx';
import type { EditorProps } from './props.ts';
import { SignatureDialog } from './SignatureDialog.tsx';
import { Stage, follow, pointOn } from './Stage.tsx';

const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** A file that nobody can look into here gets its look when it is signed. */
const UNKNOWN: SignFacts = { fields: [], signed: 0, onlyFields: false, stop: null };

/** The place of the signature on the page, with its real look. */
export function SealEditor({ lang, doc, options, set, pickPicture, signer }: EditorProps<SealOptions>) {
  const t = EDITOR_WORDS[lang];
  const { page, facts, field, shown, signature } = options;
  const size = doc.pages[page - 1]!;
  const sheet = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState<Box | null>(null);
  const [asking, setAsking] = useState(false);
  const [placed, setPlaced] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const [now] = useState(() => readableTime(localTime()));
  const found = useEffectEvent((next: SignFacts) => set({ ...withFacts(next), certificate: options.certificate ?? signer() }));
  useEffect(() => {
    let live = true;
    void view.signatures(doc.id, doc.guard !== 'none').catch(() => UNKNOWN).then((next) => { if (live) found(next); });
    return () => { live = false; };
  }, [doc.id, doc.guard]);

  // The box can be outside the window when somebody chooses a field or lets the box appear.
  useEffect(() => { void frame.current?.scrollIntoView({ block: 'nearest' }); }, [field, placed]);

  const free = field === null && shown && !facts?.onlyFields && !facts?.stop;
  const at = shownBox(options);
  const box = moving ?? (at?.page === page ? at.box : null);
  const place = (next: Box) => set({ place: { page, box: next } });
  const drag = (event: PointerEvent, scale: number, next: (from: readonly [number, number], to: readonly [number, number]) => Box, click: boolean) => {
    event.stopPropagation();
    const from = pointOn(sheet.current!, event, scale);
    let last: Box | null = null;
    follow(event, (moved) => {
      last = next(from, pointOn(sheet.current!, moved, scale));
      setMoving(last);
    }, (done) => {
      setMoving(null);
      if (done && (last || click)) place(last ?? next(from, from));
    });
  };
  const keys = (change: (box: Box, dx: number, dy: number, page: typeof size) => Box) => (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (!step || !box) return;
    event.preventDefault();
    event.stopPropagation();
    const by = event.shiftKey ? 10 : 1;
    place(change(box, step[0] * by, step[1] * by, size));
  };
  const percent = ({ x, y, width, height }: Box) => ({ left: `${(x / size.width) * 100}%`, top: `${(y / size.height) * 100}%`, width: `${(width / size.width) * 100}%`, height: `${(height / size.height) * 100}%` });
  const look = box && <MarksLayer marks={sealMarks(lookOf(options, t.seal.look), box, now)} page={box} />;
  const bar = (
    <span className="group-acts palette">
      {free && <button type="button" className="named" onClick={() => { place(usualBox(size)); setPlaced(placed + 1); }}><Glyph name="area" /><span>{t.seal.here}</span></button>}
      {(field !== null || shown) && <button type="button" className="named" onClick={() => setAsking(true)}><Glyph name="signature" /><span>{t.seal.hand}</span></button>}
      {signature && <Square glyph="bin" label={t.seal.noHand} onClick={() => set({ signature: null })} />}
    </span>
  );
  return (
    <div className="editor" data-armed={free || undefined}>
      <Stage lang={lang} doc={doc} page={page} sheet={sheet} bar={bar} onPage={(next) => set({ page: next })}>
        {(scale) => (
          <div className="surface" onPointerDown={free ? (event) => drag(event, scale, (from, to) => drawnBox(from, to, size), true) : undefined}>
            {facts?.fields.map(({ name, page: own, area }, i) => own === page && area && name !== field && (
              <button key={i} type="button" className="sign-field" title={t.seal.field(name)} aria-label={t.seal.field(name)} onPointerDown={(event) => event.stopPropagation()} onClick={() => set({ field: name })}
                style={percent({ x: area.x, y: area.y, width: area.right - area.x, height: area.bottom - area.y })} />
            ))}
            {box && !free && <div className="seal-frame" ref={frame} style={percent(box)}>{look}</div>}
            {box && free && (
              <div className="seal-frame free" ref={frame} style={percent(box)} role="group" aria-label={t.seal.frame} tabIndex={0} onKeyDown={keys(moveBox)}
                onPointerDown={(event) => drag(event, scale, (from, to) => moveBox(box, to[0] - from[0], to[1] - from[1], size), false)}>
                {look}
                <button type="button" className="handle br" aria-label={t.handles.br} onKeyDown={keys(resizedBox)} onPointerDown={(event) => drag(event, scale, (from, to) => resizedBox(box, to[0] - from[0], to[1] - from[1], size), false)} />
              </div>
            )}
          </div>
        )}
      </Stage>
      {asking && <SignatureDialog lang={lang} kind="signature" last={signature} pickPicture={pickPicture} onClose={() => setAsking(false)} onDone={(next) => { set({ signature: next }); setAsking(false); }} />}
    </div>
  );
}
