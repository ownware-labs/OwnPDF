import { useEffect, useRef } from 'react';
import { view } from '../engines/viewClient.ts';

const STEP = 120;

/** Draws a page when it comes near the screen. The width is rounded up, so nearby sizes share one picture. */
export function PageThumb({ fileId, page, width }: { fileId: string; page: number; width: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pixels = Math.ceil((width * Math.min(devicePixelRatio, 2)) / STEP) * STEP;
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
