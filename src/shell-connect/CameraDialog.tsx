import { useEffect, useId, useRef, useState } from 'react';
import { Problem, type ProblemCode } from '../core/errors.ts';
import { openCamera, takePhoto, type Camera } from '../engines/camera.ts';
import type { Words } from '../i18n/words.ts';
import { SelectField } from '../shell/fields.tsx';

const codeOf = (error: unknown): ProblemCode => (error instanceof Problem ? error.code : 'camera-busy');

/** Takes one photo after the other. Each photo is a page. "first" is the number of the next page. */
export default function CameraDialog({ t, first, onPhoto, onClose }: { t: Words; first: number; onPhoto: (photo: File) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const title = useId();
  const [wanted, setWanted] = useState<string | null>(null);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<ProblemCode | null>(null);
  const [taken, setTaken] = useState(0);
  /** Photos that are not a page yet. */
  const [waiting, setWaiting] = useState(0);
  const [leaving, setLeaving] = useState(false);
  // The page adds each photo to its files, so "first" grows while this window is open.
  const [start] = useState(first);
  useEffect(() => dialog.current!.showModal(), []);
  useEffect(() => {
    let current: Camera | null = null;
    let left = false;
    openCamera(wanted).then((opened) => {
      if (left) return opened.stop();
      current = opened;
      video.current!.srcObject = opened.stream;
      setCamera(opened);
    }, (error: unknown) => { if (!left) setProblem(codeOf(error)); });
    return () => {
      left = true;
      current?.stop();
    };
  }, [wanted]);

  const shoot = () => {
    const number = taken + 1;
    setTaken(number);
    setWaiting((count) => count + 1);
    takePhoto(video.current!, `${t.camera.page(start + number - 1)}.jpg`).then(onPhoto, (error: unknown) => setProblem(codeOf(error))).finally(() => setWaiting((count) => count - 1));
  };
  // A person who leaves at once must still get every photo. A problem keeps the window open.
  const mustWait = waiting > 0 && !problem;
  useEffect(() => {
    if (leaving && !mustWait && !problem) dialog.current!.close();
  }, [leaving, mustWait, problem]);
  return (
    <dialog ref={dialog} className="camera" aria-labelledby={title} onClose={onClose}
      onCancel={(event) => { if (mustWait) { event.preventDefault(); setLeaving(true); } }}>
      <h2 id={title}>{t.camera.title}</h2>
      {problem ? <p className="note" role="alert"><strong>{t.problem[problem].title}.</strong> {t.problem[problem].help}</p> : (
        <>
          <div className="lens"><video ref={video} autoPlay playsInline muted aria-label={t.camera.title} onPlaying={() => setReady(true)} /></div>
          <p className="help" role="status">{!ready ? t.camera.starting : leaving ? t.camera.saving : taken ? t.camera.taken(taken) : t.camera.tip}</p>
          {camera && camera.others.length > 1 && <SelectField label={t.camera.which} value={camera.id} options={camera.others.map(({ id, name }) => ({ value: id, text: name }))} onChange={(id) => { setReady(false); setWanted(id); }} />}
        </>
      )}
      <div className="dialog-go">
        {!problem && <button type="button" className="go" disabled={!ready || leaving} onClick={shoot}>{t.camera.shoot}</button>}
        <button type="button" className="plain" onClick={() => (mustWait ? setLeaving(true) : dialog.current!.close())}>{taken ? t.camera.done : t.camera.close}</button>
      </div>
    </dialog>
  );
}
