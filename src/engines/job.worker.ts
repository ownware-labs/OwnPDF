import type { Plan } from '../core/types.ts';
import { assemble, imagesToPdf, splitSize } from './assemble.ts';
import { asProblem } from './failure.ts';
import { extractPictures, renderPages } from './pictures.ts';
import type { JobFile, JobNote, JobReply, JobReport, JobRequest, OutputFile } from './protocol.ts';
import { zipFiles } from './zip.ts';

/** Runs one job and then ends. A new job gets a new worker, so all memory comes back. */

const send = (reply: JobReply) => self.postMessage(reply);
const progress = (done: number, total: number) => send({ type: 'progress', done, total });

function carryOut(plan: Plan, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  switch (plan.kind) {
    case 'assemble': return assemble(plan, files, report);
    case 'split-by-size': return splitSize(plan, files, report);
    case 'images-to-pdf': return imagesToPdf(plan, files, report);
    case 'render': return renderPages(plan, files, report);
    case 'extract-images': return extractPictures(plan, files, report);
  }
}

self.onmessage = async (event: MessageEvent<JobRequest>) => {
  const request = event.data;
  const notes: JobNote[] = [];
  try {
    if (request.type === 'zip') {
      const blob = await zipFiles(request.files, progress);
      send({ type: 'done', files: [{ name: '', blob, pages: null }], notes });
      return;
    }
    const files = await carryOut(request.plan, request.files, { progress, note: (code, detail) => void notes.push({ code, detail }) });
    const makesPdf = files.some((file) => file.pages !== null);
    if (makesPdf) for (const file of request.files) if (file.guarded) notes.push({ code: 'unprotected', detail: file.name });
    send({ type: 'done', files, notes });
  } catch (error) {
    const problem = asProblem(error);
    send({ type: 'failed', problem: problem.code, detail: problem.detail });
  }
};
