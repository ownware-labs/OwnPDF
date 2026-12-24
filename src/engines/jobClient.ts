import { Problem } from '../core/errors.ts';
import type { Note } from '../core/session.ts';
import type { JobReply, JobRequest, OutputFile } from './protocol.ts';
import { end, keep } from './workers.ts';

export interface RunningJob {
  /** Resolves to null when the user cancels. */
  result: Promise<{ files: OutputFile[]; notes: Note[] } | null>;
  cancel: () => void;
}

/** Runs one job in its own worker. Cancel ends the worker at once, in the middle of any step. */
export function startJob(request: JobRequest, onProgress: (done: number, total: number) => void): RunningJob {
  const worker = keep(new Worker(new URL('./job.worker.ts', import.meta.url), { type: 'module' }));
  let cancel = () => {};
  const result = new Promise<{ files: OutputFile[]; notes: Note[] } | null>((resolve, reject) => {
    cancel = () => resolve(null);
    worker.onmessage = (event: MessageEvent<JobReply>) => {
      const reply = event.data;
      if (reply.type === 'progress') onProgress(reply.done, reply.total);
      else if (reply.type === 'done') resolve({ files: reply.files, notes: reply.notes });
      else reject(new Problem(reply.problem, reply.detail));
    };
    worker.onerror = (event) => reject(new Problem('job-failed', event.message));
    worker.postMessage(request);
  }).finally(() => end(worker));
  return { result, cancel: () => cancel() };
}
