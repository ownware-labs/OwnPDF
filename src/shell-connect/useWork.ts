import { useCallback, useEffect, useReducer, useRef } from 'react';
import { Problem } from '../core/errors.ts';
import type { Picture } from '../core/marks.ts';
import { OPEN_RULES, emptySession, reduce, type ResultFile } from '../core/session.ts';
import type { Certificate } from '../core/sign/certificate.ts';
import { picturesIn } from '../core/stamp.ts';
import type { Doc, Plan } from '../core/types.ts';
import { startChain } from '../engines/chain.ts';
import { startJob, type RunningJob } from '../engines/jobClient.ts';
import { jobFile } from '../engines/jobFile.ts';
import type { JobKey, OutputFile } from '../engines/protocol.ts';
import { readPicture } from '../engines/userPicture.ts';
import { view } from '../engines/viewClient.ts';
import type { ToolDef } from '../shell/toolDef.ts';
import { logicById } from '../tools/registry.ts';

/** Joins the session state to the workers. The bytes of the files stay in the view client and in outputs. */
export function useWork() {
  const [session, send] = useReducer(reduce, emptySession);
  const nextId = useRef(1);
  const rules = useRef(OPEN_RULES);
  const known = useRef(new Set<string>());
  const outputs = useRef(new Map<string, OutputFile>());
  const shown = useRef(new Set<string>());
  const job = useRef<RunningJob | null>(null);
  const pictures = useRef(new Map<string, { blob: Blob; src: string }>());

  /** The certificate that the user opened last. It stays in memory only, until the user leaves the tool. */
  const signing = useRef<{ certificate: Certificate; key: JobKey } | null>(null);
  const visit = useRef(0);

  const load = useCallback((first: string) => {
    const open = (id: string): void => {
      view.open(id).then((opened) => {
        if (!('files' in opened)) return send({ type: 'opened', id, facts: opened });
        if (!known.current.has(id)) return;
        // The files from a ZIP file take its place. A tool for one file keeps only the first of them.
        const files = opened.files.map((file) => ({ id: `f${nextId.current++}`, ...file }));
        send({ type: 'unpacked', id, files: files.map((file) => ({ id: file.id, name: file.name, size: file.blob.size })), skipped: opened.skipped });
        for (const file of files.slice(0, rules.current.maxFiles ?? files.length)) {
          view.register(file.id, file.name, file.blob, '');
          known.current.add(file.id);
          open(file.id);
        }
      }, (error: unknown) => {
        if (known.current.has(id)) send({ type: 'open-failed', id, problem: error instanceof Problem ? error.code : 'job-failed' });
      });
    };
    open(first);
  }, []);

  /** A result of the last tool can have a password that the user just chose. The next tool must not ask for it again. */
  const addFiles = useCallback((files: File[], passwords: string[] = []) => {
    if (!files.length) return;
    const added = files.map((file, i) => ({ id: `f${nextId.current++}`, file, password: passwords[i] ?? '' }));
    send({ type: 'add', files: added.map(({ id, file }) => ({ id, name: file.name, size: file.size })) });
    for (const { id, file, password } of added.slice(0, rules.current.maxFiles ?? undefined)) {
      view.register(id, file.name, file, password);
      known.current.add(id);
      load(id);
    }
  }, [load]);

  const unlock = useCallback((id: string, password: string) => {
    const source = view.source(id);
    if (!source) return;
    view.register(id, source.name, source.blob, password);
    send({ type: 'opening', id });
    load(id);
  }, [load]);

  const enter = useCallback((tool: ToolDef | null) => {
    job.current?.cancel();
    for (const { src } of pictures.current.values()) URL.revokeObjectURL(src);
    pictures.current.clear();
    signing.current = null;
    visit.current++;
    const manifest = tool?.logic.manifest;
    rules.current = manifest ? { writesFile: manifest.writesFile, mends: manifest.mends ?? false, accepts: manifest.accepts, maxFiles: manifest.maxFiles, fresh: manifest.editor ? tool.logic.defaults : null } : OPEN_RULES;
    send({ type: 'use-tool', tool: manifest?.id ?? null, options: tool?.logic.defaults ?? {}, view: manifest?.views[0] ?? 'files', rules: rules.current });
  }, []);

  const run = useCallback((plan: Plan, docs: Doc[]) => {
    const needed = [...picturesIn(plan)].flatMap((id) => pictures.current.has(id) ? [{ id, blob: pictures.current.get(id)!.blob }] : []);
    const keys = plan.kind === 'certify' && signing.current ? [signing.current.key] : [];
    send({ type: 'job', done: 0, total: 1 });
    const running = plan.kind === 'chain' ? startChain(plan, docs, logicById, document.baseURI, (done, total, step) => send({ type: 'job', done, total, step }))
      : startJob({ type: 'run', plan, files: docs.map(jobFile), pictures: needed, keys, home: document.baseURI }, (done, total) => send({ type: 'job', done, total }));
    job.current = running;
    running.result.then((out) => {
      if (job.current !== running) return;
      if (!out) return send({ type: 'job-stopped' });
      const made = out.files.map((file): ResultFile => {
        const id = `r${nextId.current++}`;
        outputs.current.set(id, file);
        view.register(id, file.name, file.blob, file.password ?? '');
        return { id, name: file.name, size: file.blob.size, pages: file.pages, before: file.before };
      });
      send({ type: 'job-done', result: { files: made, archive: plan.archive, notes: out.notes } });
    }, (error: unknown) => {
      const problem = error instanceof Problem ? error : new Problem('job-failed', String(error));
      if (job.current === running) send({ type: 'job-failed', code: problem.code, detail: problem.detail, step: problem.step });
    });
  }, []);

  /** Prepares a picture for the pages. It throws a Problem when the browser cannot read the file. */
  const addPicture = useCallback(async (file: Blob): Promise<Picture> => {
    const { blob, width, height } = await readPicture(file);
    const picture = { asset: `p${nextId.current++}`, src: URL.createObjectURL(blob), width, height };
    pictures.current.set(picture.asset, { blob, src: picture.src });
    return picture;
  }, []);

  /** Opens a certificate file. The key stays here, and the screen gets only what the certificate says. */
  const openCertificate = useCallback(async (file: Blob, password: string): Promise<Certificate> => {
    const now = visit.current;
    const { certificate, chain, key } = await view.openKey(file, password);
    // The user left the tool in the meantime, so the key must not stay.
    if (visit.current !== now) throw new Problem('certificate-missing');
    const id = `k${nextId.current++}`;
    signing.current = { certificate: { ...certificate, id }, key: { id, chain, key } };
    return signing.current.certificate;
  }, []);
  const signer = useCallback((): Certificate | null => signing.current?.certificate ?? null, []);

  const cancel = useCallback(() => job.current?.cancel(), []);
  const output = useCallback((id: string) => outputs.current.get(id), []);

  // Free the memory of files and results that the screen no longer shows. An id counts only after the screen has shown it once:
  // this can run between the arrival of a new file and its first drawing.
  useEffect(() => {
    const now = new Set([...session.files, ...(session.result?.files ?? [])].map((file) => file.id));
    for (const id of now) shown.current.add(id);
    for (const id of shown.current) {
      if (now.has(id)) continue;
      shown.current.delete(id);
      known.current.delete(id);
      outputs.current.delete(id);
      view.forget(id);
    }
  }, [session.files, session.result]);

  return { session, send, addFiles, addPicture, openCertificate, signer, unlock, enter, run, cancel, output };
}

export type Work = ReturnType<typeof useWork>;
