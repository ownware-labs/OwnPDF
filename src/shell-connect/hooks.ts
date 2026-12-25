import { useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type DragEvent } from 'react';
import type { DragProps, DropSide } from '../shell/Tiles.tsx';

export function useMedia(query: string): boolean {
  const subscribe = useCallback((changed: () => void) => {
    const media = matchMedia(query);
    media.addEventListener('change', changed);
    return () => media.removeEventListener('change', changed);
  }, [query]);
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}

const readRoute = () => /^#\/([a-z-]+(?:\/[a-z0-9]+)?)$/.exec(location.hash)?.[1] ?? null;
const onHash = (changed: () => void) => {
  addEventListener('hashchange', changed);
  return () => removeEventListener('hashchange', changed);
};

/** The address holds the open tool, so the Back button and links work on any static host. */
export const useRoute = (): string | null => useSyncExternalStore(onHash, readRoute);
export const goTo = (id: string | null): void => {
  location.hash = id ? `/${id}` : '/';
};

const holdsFiles = (event: globalThis.DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;

/** Files can be dropped anywhere on the page. */
export function useFileDrop(onFiles: (files: File[]) => void): boolean {
  const [over, setOver] = useState(false);
  const drop = useEffectEvent((files: File[]) => onFiles(files));
  useEffect(() => {
    const stop = new AbortController();
    const listen = (type: 'dragover' | 'dragleave' | 'drop', act: (event: globalThis.DragEvent) => void) =>
      addEventListener(type, (event) => { if (holdsFiles(event)) act(event); }, { signal: stop.signal });
    listen('dragover', (event) => { event.preventDefault(); setOver(true); });
    listen('dragleave', (event) => { if (!event.relatedTarget) setOver(false); });
    listen('drop', (event) => { event.preventDefault(); setOver(false); drop([...event.dataTransfer!.files]); });
    return () => stop.abort();
  }, []);
  return over;
}

export interface TileDrag { propsFor: (id: string) => DragProps; over: { id: string; side: DropSide } | null }

/** Moves a tile with the mouse. The buttons on the tiles do the same for keyboard and touch. */
export function useTileDrag(order: string[], commit: (id: string, before: string | null) => void): TileDrag {
  const [over, setOver] = useState<TileDrag['over']>(null);
  const dragged = useRef<string | null>(null);
  const latest = useRef({ order, commit });
  useEffect(() => { latest.current = { order, commit }; });

  const propsFor = useCallback((id: string): DragProps => {
    const side = (event: DragEvent): DropSide => {
      const box = event.currentTarget.getBoundingClientRect();
      return event.clientX < box.left + box.width / 2 ? 'before' : 'after';
    };
    const end = () => { dragged.current = null; setOver(null); };
    return {
      draggable: true,
      onDragStart: (event) => {
        dragged.current = id;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', '');
      },
      onDragOver: (event) => {
        if (dragged.current === null) return;
        event.preventDefault();
        const next = side(event);
        setOver((old) => (old?.id === id && old.side === next ? old : { id, side: next }));
      },
      onDrop: (event) => {
        const moved = dragged.current;
        if (moved === null) return;
        event.preventDefault();
        const list = latest.current.order;
        const before = side(event) === 'before' ? id : (list[list.indexOf(id) + 1] ?? null);
        end();
        if (moved !== before) latest.current.commit(moved, before);
      },
      onDragEnd: end,
    };
  }, []);
  return { propsFor, over };
}
