import { useCallback, useEffect, useReducer, useRef } from 'react';
import { Problem } from '../core/errors.ts';
import { OPEN_RULES, emptySession, reduce, type ResultFile } from '../core/session.ts';
import type { Doc, Plan } from '../core/types.ts';
import { startJob, type RunningJob } from '../engines/jobClient.ts';
import type { OutputFile } from '../engines/protocol.ts';
import { view } from '../engines/viewClient.ts';
import type { ToolDef } from '../shell/toolDef.ts';

/** Joins the session state to the workers. The bytes of the files stay in the view client and in outputs. */
export function useWork() {
  const [session, send] = useReducer(reduce, emptySession);
  const nextId = useRef(1);
  const rules = useRef(OPEN_RULES);
  const known = useRef(new Set<string>());
  const outputs = useRef(new Map<string, OutputFile>());
  const shown = useRef(new Set<string>());
  const job = useRef<RunningJob | null>(null);

  const load = useCallback((id: string) => {
    view.open(id).then(
      (facts) => send({ type: 'opened', id, facts }),
      (error: unknown) => {
        if (known.current.has(id)) send({ type: 'open-failed', id, problem: error instanceof Problem ? error.code : 'job-failed' });
      });
  }, []);

  const addFiles = useCallback((files: File[]) => {
    if (!files.length) return;
    const added = files.map((file) => ({ id: `f${nextId.current++}`, file }));
    send({ type: 'add', files: added.map(({ id, file }) => ({ id, name: file.name, size: file.size })) });
    for (const { id, file } of rules.current.maxFiles === 1 ? added.slice(0, 1) : added) {
      view.register(id, file, '');
      known.current.add(id);
      load(id);
    }
  }, [load]);

  const unlock = useCallback((id: string, password: string) => {
    const source = view.source(id);
    if (!source) return;
    view.register(id, source.blob, password);
    send({ type: 'opening', id });
    load(id);
  }, [load]);

  const enter = useCallback((tool: ToolDef | null) => {
    job.current?.cancel();
    const manifest = tool?.logic.manifest;
    rules.current = manifest ? { writesFile: manifest.writesFile, accepts: manifest.accepts, maxFiles: manifest.maxFiles } : OPEN_RULES;
    send({ type: 'use-tool', tool: manifest?.id ?? null, options: tool?.logic.defaults ?? {}, view: manifest?.views[0] ?? 'files', rules: rules.current });
  }, []);

  const run = useCallback((plan: Plan, docs: Doc[]) => {
    const files = docs.map((doc) => ({ id: doc.id, name: doc.name, kind: doc.kind, guarded: doc.guard !== 'none', ...view.source(doc.id)! }));
    send({ type: 'job', done: 0, total: 1 });
    const running = startJob({ type: 'run', plan, files }, (done, total) => send({ type: 'job', done, total }));
    job.current = running;
    running.result.then((out) => {
      if (job.current !== running) return;
      if (!out) return send({ type: 'job-stopped' });
      const made = out.files.map((file): ResultFile => {
        const id = `r${nextId.current++}`;
        outputs.current.set(id, file);
        view.register(id, file.blob, '');
        return { id, name: file.name, size: file.blob.size, pages: file.pages };
      });
      send({ type: 'job-done', result: { files: made, archive: plan.archive, notes: out.notes } });
    }, (error: unknown) => {
      const problem = error instanceof Problem ? error : new Problem('job-failed', String(error));
      if (job.current === running) send({ type: 'job-failed', code: problem.code, detail: problem.detail });
    });
  }, []);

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

  return { session, send, addFiles, unlock, enter, run, cancel, output };
}

export type Work = ReturnType<typeof useWork>;
