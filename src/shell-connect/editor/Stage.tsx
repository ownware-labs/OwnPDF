import { useEffect, useRef, useState, type PointerEvent, type ReactNode, type Ref } from 'react';
import type { Unit } from '../../core/marks.ts';
import type { Lang } from '../../core/tool.ts';
import type { Doc } from '../../core/types.ts';
import { READER_WORDS } from '../../i18n/reader.ts';
import { EditorBar } from '../../shell/EditorBar.tsx';
import { PageThumb } from '../PageThumb.tsx';

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const FIT = ZOOMS.indexOf(1);
const LARGEST = 2;
/** The toolbar, the frame and the edges around the page, in screen pixels. */
const AROUND = 240;
const MIN_HEIGHT = 320;

/** One large page to work on. With "whole" the page is never higher than the window. The children lie over the page and use the same scale: screen pixels for one point. */
export function Stage({ lang, doc, page, whole = false, onPage, bar, sheet, children }: {
  lang: Lang; doc: Doc; page: number; whole?: boolean; onPage: (page: number) => void; bar?: ReactNode; sheet?: Ref<HTMLDivElement>; children: (scale: number) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [step, setStep] = useState(FIT);
  useEffect(() => {
    const element = box.current!;
    const watcher = new ResizeObserver(() => setRoom({ width: element.clientWidth, height: Math.max(MIN_HEIGHT, innerHeight - AROUND) }));
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);
  useEffect(() => { box.current!.scrollTop = 0; }, [page]);
  const facts = doc.pages[page - 1]!;
  const wide = Math.max(room.width - 40, 200) / facts.width;
  const scale = Math.min(LARGEST, whole ? Math.min(wide, room.height / facts.height) : wide) * ZOOMS[step]!;
  return (
    <>
      <EditorBar lang={lang} page={page} pages={doc.pages.length} zoom={ZOOMS[step]!} canOut={step > 0} canIn={step < ZOOMS.length - 1} onPage={onPage} onZoom={(by) => setStep(step + by)}>{bar}</EditorBar>
      <div className="stage" ref={box} tabIndex={0} role="region" aria-label={`${READER_WORDS[lang].page} ${page}`}>
        {room.width > 0 && (
          <div className="page-sheet" ref={sheet} style={{ width: facts.width * scale, height: facts.height * scale }}>
            <PageThumb key={`${doc.id} ${page}`} fileId={doc.id} page={page} width={facts.width * scale} />
            {children(scale)}
          </div>
        )}
      </div>
    </>
  );
}

/** The place of the pointer on the page, in points. */
export function pointOn(sheet: Element, event: { clientX: number; clientY: number }, scale: number): Unit {
  const box = sheet.getBoundingClientRect();
  return [(event.clientX - box.left) / scale, (event.clientY - box.top) / scale];
}

/** Follows one press of the pointer, from any element, until it ends. */
export function follow(event: PointerEvent, move: (event: globalThis.PointerEvent) => void, end: (done: boolean) => void): void {
  if (event.button !== 0) return;
  event.preventDefault();
  const { pointerId } = event;
  const stop = new AbortController();
  const listen = (type: 'pointermove' | 'pointerup' | 'pointercancel', act: (event: globalThis.PointerEvent) => void) =>
    addEventListener(type, (next) => { if (next.pointerId === pointerId) act(next); }, { signal: stop.signal });
  listen('pointermove', move);
  listen('pointerup', () => { stop.abort(); end(true); });
  listen('pointercancel', () => { stop.abort(); end(false); });
}
