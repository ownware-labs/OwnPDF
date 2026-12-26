import { Problem, type StepPlace } from '../core/errors.ts';
import { uniqueNames } from '../core/fileNames.ts';
import type { Note } from '../core/session.ts';
import type { Doc, JobPlan, Plan } from '../core/types.ts';
import { chainNotes, passes, picturesOf, stepJobs, suffixAt, type FindTool } from '../core/workflow/steps.ts';
import type { Step } from '../core/workflow/workflow.ts';
import { startJob, type RunningJob } from './jobClient.ts';
import { jobFile } from './jobFile.ts';
import type { OutputFile } from './protocol.ts';
import { dataBlob } from './userPicture.ts';
import { view } from './viewClient.ts';

/** Runs the steps of a workflow. Each job has its own worker, and the files between two steps stay in memory only. */

type ChainPlan = Extract<Plan, { kind: 'chain' }>;
type Progress = (done: number, total: number, step: StepPlace) => void;

let made = 0;

/** A file that a step has nothing to do with. */
const unchanged = (doc: Doc): OutputFile => {
  const { blob, password } = view.source(doc.id)!;
  return { name: doc.name, blob, pages: doc.kind === 'pdf' ? doc.pages.length : null, ...(password && { password }) };
};

export function startChain({ steps, suffix, lang }: ChainPlan, docs: Doc[], find: FindTool, home: string, onProgress: Progress): RunningJob {
  const notes: Note[] = [];
  let running: RunningJob | null = null;
  let stopped = false;

  /** Null: the user stopped it. */
  const runJob = async (step: Step, plan: JobPlan, files: Doc[], progress: (share: number) => void): Promise<OutputFile[] | null> => {
    const pictures = picturesOf(step).map(({ asset, src }) => ({ id: asset, blob: dataBlob(src) }));
    running = startJob({ type: 'run', plan, files: files.map(jobFile), pictures, keys: [], home }, (done, total) => progress(done / Math.max(total, 1)));
    try {
      const out = await running.result;
      notes.push(...(out?.notes ?? []));
      return out?.files ?? null;
    } catch (error) {
      if (!(error instanceof Problem) || !passes(find(step.tool)!.manifest, error.code, files)) throw error;
      notes.push({ code: error.code, detail: files[0]!.name });
      return files.map(unchanged);
    }
  };

  const runStep = async (step: Step, files: Doc[], place: StepPlace): Promise<OutputFile[] | null> => {
    // The user can also stop between two steps, while no job runs.
    if (stopped) return null;
    const jobs = stepJobs(find(step.tool)!, step, files, suffixAt(place, suffix), lang);
    const out: OutputFile[] = [];
    for (const [i, { docs: own, plan }] of jobs.entries()) {
      const progress = (share: number) => onProgress(Math.round((i + share) * 1000), jobs.length * 1000, place);
      progress(0);
      const files = plan ? await runJob(step, plan, own, progress) : own.map(unchanged);
      if (!files || stopped) return null;
      out.push(...files);
    }
    const names = uniqueNames(out.map((file) => file.name));
    // The size before this step says nothing about the file that the user gave.
    return out.map(({ before: _, ...file }, i) => ({ ...file, name: names[i]! }));
  };

  /** The files between two steps, by their id. */
  const between = new Set<string>();
  const forget = (ids: string[]) => {
    for (const id of ids) {
      view.forget(id);
      between.delete(id);
    }
  };
  const open = async ({ name, blob, password = '' }: OutputFile): Promise<Doc> => {
    const id = `step-file-${(made += 1)}`;
    between.add(id);
    view.register(id, name, blob, password);
    const facts = await view.open(id);
    if ('files' in facts) throw new Problem('job-failed', name);
    return { id, name, size: blob.size, ...facts };
  };

  const runAll = async (): Promise<{ files: OutputFile[]; notes: Note[] } | null> => {
    let files = docs;
    try {
      for (const [i, step] of steps.entries()) {
        const place = { at: i + 1, of: steps.length };
        try {
          const out = await runStep(step, files, place);
          if (!out) return null;
          if (place.at === place.of) return { files: out, notes: chainNotes(steps, find, notes) };
          const [old, next]: [string[], Doc[]] = [[...between], []];
          for (const file of out) {
            if (stopped) return null;
            next.push(await open(file));
          }
          forget(old);
          files = next;
        } catch (error) {
          if (stopped) return null;
          throw error instanceof Problem ? new Problem(error.code, error.detail, place) : error;
        }
      }
      return null;
    } finally {
      forget([...between]);
    }
  };

  return { result: runAll(), cancel: () => { stopped = true; running?.cancel(); } };
}
