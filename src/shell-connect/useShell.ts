import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { backStep, type BackStep } from '../core/back.ts';
import type { Session } from '../core/session.ts';
import { onArrived, onBack, shell } from '../engines/device.ts';
import { saveNote, type SaveNote } from '../engines/saveFile.ts';

const NOTE_TIME = 8000;

/** Joins the page to the Android app around it. In a browser it does nothing. */
export function useShell({ dark, tool, session, act, take }: {
  dark: boolean; tool: string | null; session: Session; act: (step: BackStep) => void; take: (files: File[]) => void;
}): void {
  useEffect(() => shell?.look(dark), [dark]);
  const back = useEffectEvent((): boolean => {
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
    const step = backStep({ dialog: dialog !== null, job: session.job !== null, result: session.result !== null, tool });
    if (step === 'close-dialog') dialog!.close();
    else act(step);
    return step !== 'leave';
  });
  useEffect(() => onBack(() => back()), []);
  const arrive = useEffectEvent((files: File[], lost: string[]) => {
    // The open work stays when there is nothing to replace it with.
    if (files.length) take(files);
    if (lost.length) saveNote.unread(lost);
  });
  useEffect(() => onArrived((files, lost) => arrive(files, lost)), []);
}

export function useSaveNote(): SaveNote | null {
  const note = useSyncExternalStore(saveNote.subscribe, saveNote.get);
  useEffect(() => {
    if (!note || note.kind === 'busy') return;
    const timer = setTimeout(saveNote.clear, NOTE_TIME);
    return () => clearTimeout(timer);
  }, [note]);
  return note;
}
