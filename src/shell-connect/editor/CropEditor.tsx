import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { WHOLE, boxBetween, boxFor, pull, slide, withBox, type CropOptions } from '../../core/cropping.ts';
import type { Box } from '../../core/types.ts';
import { EDITOR_WORDS } from '../../i18n/editor.ts';
import type { EditorProps } from './props.ts';
import { Stage, follow, pointOn } from './Stage.tsx';

const HANDLES = ['tl', 't', 'tr', 'l', 'r', 'bl', 'b', 'br'] as const;
const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const percent = (value: number): string => `${value * 100}%`;

/** A frame over the page. Outside the frame a new one can be drawn; inside, it moves. */
export function CropEditor({ lang, doc, options, set }: EditorProps<CropOptions>) {
  const t = EDITOR_WORDS[lang];
  const facts = doc.pages[options.page - 1]!;
  const sheet = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState<Box | null>(null);
  const latest = useRef(options);
  useEffect(() => { latest.current = options; });
  const kept = moving ?? boxFor(options, options.page);
  const box = kept ?? WHOLE;

  const drag = (event: PointerEvent, scale: number, next: (x1: number, y1: number, x2: number, y2: number) => Box | null) => {
    event.stopPropagation();
    const place = (at: { clientX: number; clientY: number }) => {
      const [x, y] = pointOn(sheet.current!, at, scale);
      return [x / facts.width, y / facts.height] as const;
    };
    const [x1, y1] = place(event);
    let last: Box | null = null;
    follow(event, (at) => {
      const [x2, y2] = place(at);
      last = next(x1, y1, x2, y2) ?? last;
      setMoving(last);
    }, (done) => {
      setMoving(null);
      if (done && last) set(withBox(latest.current, last));
    });
  };
  const keys = (edges: string | null) => (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const by = event.shiftKey ? 10 : 1;
    const [dx, dy] = [(step[0] * by) / facts.width, (step[1] * by) / facts.height];
    set(withBox(options, edges ? pull(box, edges, dx, dy) : slide(box, dx, dy)));
  };
  const place = { left: percent(box.x), top: percent(box.y), width: percent(box.width), height: percent(box.height) };
  return (
    <div className="editor">
      <Stage whole lang={lang} doc={doc} page={options.page} sheet={sheet} onPage={(page) => set({ page })}>
        {(scale) => (
          <div className="surface crop" onPointerDown={(event) => drag(event, scale, boxBetween)}>
            <div className={kept ? 'crop-frame' : 'crop-frame whole'} style={place} role="group" aria-label={t.frame} tabIndex={0} onKeyDown={keys(null)}
              onPointerDown={kept ? (event) => drag(event, scale, (x1, y1, x2, y2) => slide(box, x2 - x1, y2 - y1)) : undefined}>
              {HANDLES.map((edges) => (
                <button key={edges} type="button" className={`handle ${edges}`} aria-label={t.handles[edges]} onKeyDown={keys(edges)} onPointerDown={(event) => drag(event, scale, (x1, y1, x2, y2) => pull(box, edges, x2 - x1, y2 - y1))} />
              ))}
            </div>
          </div>
        )}
      </Stage>
    </div>
  );
}
