import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { BlockEdit } from '../../core/edit/blocks.ts';
import { planPreview, type Said } from '../../core/edit/options.ts';
import { Problem } from '../../core/errors.ts';
import type { Doc } from '../../core/types.ts';
import { startJob } from '../../engines/jobClient.ts';
import { jobFile } from '../../engines/jobFile.ts';
import { view } from '../../engines/viewClient.ts';

/** Makes the changed page in the same way as the new file, and gives its picture. */

export interface PagePicture { id: string; edits: BlockEdit[]; drawn: boolean }
/** Time for the next change, such as a second press of an arrow key. */
const DELAY = 250;
let made = 0;

/** "edits" are the changes of this page. While "isBusy", nothing new is made. The last picture that is drawn stays until the next one is ready. */
export function usePreview(doc: Doc, page: number, edits: BlockEdit[], isBusy: boolean, onSaid: (said: Said[]) => void) {
  const [pictures, setPictures] = useState<PagePicture[]>([]);
  const tell = useEffectEvent(onSaid);
  const wanted = JSON.stringify(edits);
  const start = useEffectEvent(() => startJob({ type: 'run', plan: planPreview(doc.id, page, edits), files: [jobFile(doc)], pictures: [], keys: [], home: document.baseURI }, () => undefined));
  useEffect(() => {
    if (isBusy) return;
    const now = JSON.parse(wanted) as BlockEdit[];
    let stop = () => {};
    let live = true;
    const timer = setTimeout(() => {
      if (!now.length) {
        setPictures([]);
        return tell([]);
      }
      const { result, cancel } = start();
      stop = cancel;
      result.then((out) => {
        if (!live || !out) return;
        const [file] = out.files;
        const id = `preview ${(made += 1)}`;
        view.register(id, file!.name, file!.blob, file!.password ?? '');
        setPictures((old) => [...old.filter((picture) => picture.drawn).slice(-1), { id, edits: now, drawn: false }]);
        tell(out.notes.map(({ code, detail }) => ({ page, code, detail })));
      }, (error: unknown) => {
        if (live) tell([{ page, code: error instanceof Problem ? error.code : 'job-failed', detail: error instanceof Problem ? error.detail : '' }]);
      });
    }, DELAY);
    return () => {
      live = false;
      clearTimeout(timer);
      stop();
    };
  }, [wanted, isBusy, page]);

  const open = useRef(new Set<string>());
  useEffect(() => {
    const now = new Set(pictures.map((picture) => picture.id));
    for (const id of open.current) if (!now.has(id)) view.forget(id);
    open.current = now;
  }, [pictures]);
  useEffect(() => () => { for (const id of open.current) view.forget(id); }, []);

  const drawn = (id: string) => setPictures((old) => old.slice(old.findIndex((picture) => picture.id === id)).map((picture) => (picture.id === id ? { ...picture, drawn: true } : picture)));
  return { pictures, drawn };
}
