import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Problem, type ProblemCode } from '../core/errors.ts';
import { safeName } from '../core/fileNames.ts';
import type { Certificate } from '../core/sign/certificate.ts';
import type { Lang } from '../core/tool.ts';
import { saveFile } from '../engines/saveFile.ts';
import { view } from '../engines/viewClient.ts';
import { CERTIFICATE_WORDS } from '../i18n/certificate.ts';
import type { Words } from '../i18n/words.ts';
import { PasswordField, RadioField, TextField } from '../shell/fields.tsx';

/** Opens a certificate file, or makes a new one and saves it. "onOpen" keeps the key for the job. */
export default function CertificateDialog({ t, lang, last, onOpen, onDone, onClose }: {
  t: Words; lang: Lang; last: Certificate | null; onOpen: (file: Blob, password: string) => Promise<Certificate>; onDone: (certificate: Certificate) => void; onClose: () => void;
}) {
  const c = CERTIFICATE_WORDS[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, picker] = [useId(), useId()];
  const [how, setHow] = useState<'open' | 'make'>('open');
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ProblemCode | null>(null);
  useEffect(() => dialog.current!.showModal(), []);

  const ready = !busy && (how === 'open' ? file !== null : name.trim() !== '' && password !== '');
  const work = async (): Promise<Certificate> => {
    if (how === 'open') return onOpen(file!, password);
    if (password !== repeat) throw new Problem('password-mismatch');
    const made = await view.makeKey(name.trim(), password);
    const certificate = await onOpen(made, password);
    saveFile(`${safeName(name)}.p12`, made);
    return certificate;
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setProblem(null);
    work().then(onDone, (error: unknown) => {
      setProblem(error instanceof Problem ? error.code : 'job-failed');
      setBusy(false);
    });
  };
  const change = <T,>(then: (value: T) => void) => (value: T) => {
    setProblem(null);
    then(value);
  };
  const text = problem && t.problem[problem];
  return (
    <dialog ref={dialog} aria-labelledby={title} onClose={onClose}>
      <form onSubmit={submit}>
        <h2 id={title}>{c.title}</h2>
        {last && <button type="button" className="plain last-sign" onClick={() => onDone(last)}>{c.again(last.name)}</button>}
        <RadioField label={c.how} value={how} onChange={change(setHow)} options={[{ value: 'open', text: c.open, help: c.openHelp }, { value: 'make', text: c.make, help: c.makeHelp }]} />
        {how === 'open' ? (
          <>
            <div className="field file-field">
              <label htmlFor={picker} className="plain">{file ? c.other : c.choose}</label>
              <input id={picker} type="file" className="sr" accept=".p12,.pfx,application/x-pkcs12" aria-label={c.file} onChange={(event) => change(setFile)(event.target.files?.[0] ?? null)} />
              {file && <span>{file.name}</span>}
            </div>
            <PasswordField label={c.password} value={password} onChange={change(setPassword)} />
          </>
        ) : (
          <>
            <TextField label={c.name} value={name} onChange={change(setName)} />
            <PasswordField label={c.newPassword} value={password} onChange={change(setPassword)} hint={c.keep} />
            <PasswordField label={c.repeat} value={repeat} onChange={change(setRepeat)} />
          </>
        )}
        <p className="help">{c.forget}</p>
        <p className="help bad" role="alert">{text && `${text.title}. ${text.help}`}</p>
        <div className="dialog-go">
          <button type="submit" className="go" disabled={!ready}>{busy ? c.busy : how === 'open' ? c.use : c.save}</button>
          <button type="button" className="plain" onClick={() => dialog.current!.close()}>{c.close}</button>
        </div>
      </form>
    </dialog>
  );
}
