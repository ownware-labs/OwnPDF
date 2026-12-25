import { useEffect, useEffectEvent, useRef } from 'react';
import type { FileFacts } from '../core/types.ts';
import { view } from '../engines/viewClient.ts';
import { DocumentSheet } from '../shell/DocumentSheet.tsx';

const STEP = 120;

/** Draws a page when it comes near the screen. The width is rounded up, so nearby sizes share one picture. */
export function PageThumb({ fileId, page, width, onReady }: { fileId: string; page: number; width: number; onReady?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pixels = Math.ceil((width * Math.min(devicePixelRatio, 2)) / STEP) * STEP;
  const ready = useEffectEvent(() => onReady?.());
  useEffect(() => {
    const element = canvas.current!;
    const stop = new AbortController();
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      watcher.disconnect();
      void view.thumb(fileId, page, pixels, stop.signal).then((bitmap) => {
        if (!bitmap || stop.signal.aborted) return;
        element.width = bitmap.width;
        element.height = bitmap.height;
        element.getContext('2d')!.drawImage(bitmap, 0, 0);
        element.dataset.ready = 'true';
        ready();
      });
    }, { rootMargin: '400px' });
    watcher.observe(element);
    return () => {
      stop.abort();
      watcher.disconnect();
    };
  }, [fileId, page, pixels]);
  return <canvas ref={canvas} aria-hidden="true" />;
}

/** The first page of a file, or a drawing when the file has no pages yet. */
export function FileFace({ fileId, facts, page, width }: { fileId: string; facts: FileFacts; page: number; width: number }) {
  if (facts.kind === 'pdf' || facts.kind === 'image') return <PageThumb fileId={fileId} page={page} width={width} />;
  return <DocumentSheet kind={facts.kind} format={facts.format} />;
}
