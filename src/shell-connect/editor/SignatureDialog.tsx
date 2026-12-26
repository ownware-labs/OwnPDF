import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { INK } from '../../core/editing.ts';
import { boxAround, fitText, thinOut, type FontName, type InkMark, type Mark, type Picture, type Signature, type Unit } from '../../core/marks.ts';
import type { Lang } from '../../core/tool.ts';
import { EDITOR_WORDS } from '../../i18n/editor.ts';
import { MARK_WORDS } from '../../i18n/marks.ts';
import { ColorField, RadioField, TextField } from '../../shell/fields.tsx';
import { MarkShape, StillMark } from '../../shell/MarksLayer.tsx';
import { follow, pointOn } from './Stage.tsx';

const PAD = { width: 480, height: 180 };
const FONTS: FontName[] = ['hand', 'script', 'brush'];
const inkMark = (strokes: Unit[][], color: string): InkMark => ({ kind: 'ink', id: '', page: 1, ...boxAround(strokes), color, line: 3, opacity: 1 });
const textMark = (text: string, font: FontName, color: string): Mark =>
  fitText({ kind: 'text', id: '', page: 1, x: 0, y: 0, width: 0, height: 0, text, font, bold: false, size: 40, color, opacity: 1, angle: 0, align: 'left' });

function still(signature: Signature): Mark {
  if (signature.kind === 'text') return textMark(signature.text, signature.font, signature.color);
  const place = { id: '', page: 1, x: 0, y: 0, opacity: 1 };
  if (signature.kind === 'picture') return { ...place, kind: 'picture', ...signature.picture, angle: 0, multiply: false };
  return { ...place, kind: 'ink', strokes: signature.strokes, width: signature.width, height: signature.height, color: signature.color, line: 3 };
}

/** Makes a signature. It stays in the memory of this page and goes away with it. */
export function SignatureDialog({ lang, kind, name: known = '', last, pickPicture, onDone, onClose }: {
  lang: Lang; kind: 'signature' | 'initials'; name?: string; last: Signature | null; pickPicture: (done: (picture: Picture) => void) => void; onDone: (signature: Signature) => void; onClose: () => void;
}) {
  const [t, m] = [EDITOR_WORDS[lang], MARK_WORDS[lang]];
  const dialog = useRef<HTMLDialogElement>(null);
  const pad = useRef<HTMLDivElement>(null);
  const title = useId();
  const [how, setHow] = useState<'draw' | 'type' | 'picture'>('draw');
  const [strokes, setStrokes] = useState<Unit[][]>([]);
  const [now, setNow] = useState<Unit[]>([]);
  const [name, setName] = useState(known);
  const [font, setFont] = useState<FontName>('hand');
  const [color, setColor] = useState(INK);
  useEffect(() => dialog.current!.showModal(), []);

  const press = (event: PointerEvent) => {
    const scale = pad.current!.clientWidth / PAD.width;
    const points = [pointOn(pad.current!, event, scale)];
    setNow([...points]);
    follow(event, (next) => {
      points.push(pointOn(pad.current!, next, scale));
      setNow([...points]);
    }, (done) => {
      setNow([]);
      if (done) setStrokes((old) => [...old, thinOut(points, 1.5)]);
    });
  };
  const all = now.length ? [...strokes, now] : strokes;
  const ready = how === 'draw' ? strokes.length > 0 : how === 'type' ? name.trim() !== '' : false;
  const finish = () => {
    if (how === 'type') return onDone({ kind: 'text', text: name.trim(), font, color });
    const { strokes: shares, width, height } = boxAround(strokes);
    // A single dot or a straight line has no height, and no size to fit.
    onDone({ kind: 'ink', strokes: shares, width: Math.max(width, 1), height: Math.max(height, 1), color });
  };
  return (
    <dialog ref={dialog} aria-labelledby={title} onClose={onClose} onPointerDown={(event) => { if (event.target === dialog.current) dialog.current.close(); }}>
      <form method="dialog" onSubmit={(event) => { event.preventDefault(); if (ready) finish(); }}>
        <h2 id={title}>{t[kind]}</h2>
        {last && <button type="button" className="plain last-sign" onClick={() => onDone(last)}><StillMark mark={still(last)} /><span>{t.again}</span></button>}
        <RadioField label={t.how} value={how} onChange={setHow} options={[{ value: 'draw', text: t.draw }, { value: 'type', text: t.type }, { value: 'picture', text: t.picture }]} />
        {how === 'draw' && (
          <div className="pad" ref={pad} onPointerDown={press} role="img" aria-label={t.drawHere}>
            <svg viewBox={`0 0 ${PAD.width} ${PAD.height}`} aria-hidden="true">{all.length > 0 && <MarkShape mark={inkMark(all, color)} />}</svg>
            {!all.length && <p>{t.drawHere}</p>}
          </div>
        )}
        {how === 'type' && (
          <>
            <TextField label={t.yourName} value={name} onChange={setName} />
            <fieldset className="field sign-fonts">
              <legend>{m.font}</legend>
              {FONTS.map((value) => (
                <label key={value} className="check"><input type="radio" name="sign-font" checked={font === value} aria-label={m.fonts[value]} onChange={() => setFont(value)} /><StillMark mark={textMark(name.trim() || m.fonts[value], value, color)} /></label>
              ))}
            </fieldset>
          </>
        )}
        {how === 'picture' && <div className="field"><button type="button" className="plain" onClick={() => pickPicture((picture) => onDone({ kind: 'picture', picture }))}>{m.choosePicture}</button><p className="help">{t.signPicture}</p></div>}
        {how !== 'picture' && <ColorField label={m.color} value={color} onChange={setColor} />}
        <div className="dialog-go">
          {how !== 'picture' && <button type="submit" className="go" disabled={!ready}>{t.use}</button>}
          {how === 'draw' && <button type="button" className="plain" disabled={!strokes.length} onClick={() => setStrokes([])}>{t.clear}</button>}
          <button type="button" className="plain" onClick={() => dialog.current!.close()}>{t.close}</button>
        </div>
      </form>
    </dialog>
  );
}
