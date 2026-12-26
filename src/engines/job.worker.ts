import { asProblem } from '../core/errors.ts';
import type { Plan } from '../core/types.ts';
import { writeArchive } from './archive.ts';
import { assemble, imagesToPdf, splitSize } from './assemble.ts';
import { writeReport } from './compareReport.ts';
import { compress } from './compress.ts';
import { editTexts } from './editText.ts';
import { exportFiles } from './export.ts';
import { fillForms } from './fill.ts';
import { flatten } from './flatten.ts';
import { readScans } from './ocr.ts';
import { documentsToPdf } from './office.ts';
import { extractPictures, renderPages } from './pictures.ts';
import type { Note } from '../core/session.ts';
import type { JobReply, JobReport, JobRequest, OutputFile } from './protocol.ts';
import { redactFiles } from './redact.ts';
import { repair } from './repair.ts';
import { writeAnswers, writeRequests } from './request.ts';
import { scanPhotos } from './scan.ts';
import { secure } from './security.ts';
import { crop, stamp } from './stamp.ts';
import { stored } from './stored.ts';
import { zipFiles } from './zip.ts';

/** Runs one job and then ends. A new job gets a new worker, so all memory comes back. */

const send = (reply: JobReply) => self.postMessage(reply);
const progress = (done: number, total: number) => send({ type: 'progress', done, total });

function carryOut({ plan, files, pictures, keys, home }: Extract<JobRequest, { type: 'run' }>, report: JobReport): Promise<OutputFile[]> {
  switch (plan.kind) {
    case 'assemble': return assemble(plan, files, report);
    case 'split-by-size': return splitSize(plan, files, report);
    case 'images-to-pdf': return imagesToPdf(plan, files, report);
    case 'render': return renderPages(plan, files, report);
    case 'extract-images': return extractPictures(plan, files, report);
    case 'stamp': return stamp(plan, files, pictures, report);
    case 'crop': return crop(plan, files, report);
    case 'fill': return fillForms(plan, files, report);
    case 'flatten': return flatten(plan, files, report);
    case 'compress': return compress(plan, files, report);
    case 'security': return secure(plan, files, report);
    case 'office': return documentsToPdf(plan, files, home, report);
    case 'export': return exportFiles(plan, files, report);
    case 'ocr': return readScans(plan, files, report);
    case 'archive': return writeArchive(plan, files, report);
    case 'edit-text': return editTexts(plan, files, report);
    case 'redact': return redactFiles(plan, files, report);
    case 'certify': return import('./sign.ts').then(({ signFiles }) => signFiles(plan, files, keys, pictures, report));
    case 'request': return writeRequests(plan, files, report);
    case 'answer': return writeAnswers(plan, files, pictures, report);
    case 'repair': return repair(plan, files, report);
    case 'compare': return writeReport(plan, files, report);
    case 'scan': return scanPhotos(plan, files, report);
  }
}

/** Protect and Unlock change the protection because the user asked for it. */
const losesProtection = (plan: Plan, files: OutputFile[]): boolean => plan.kind !== 'security' && files.some((file) => file.pages !== null);

self.onmessage = async (event: MessageEvent<JobRequest>) => {
  const request = event.data;
  const notes: Note[] = [];
  try {
    if (request.type === 'zip') {
      const blob = await stored(await zipFiles(request.files, progress));
      send({ type: 'done', files: [{ name: '', blob, pages: null }], notes });
      return;
    }
    const files = await carryOut(request, { progress, note: (code, detail, about) => void notes.push({ code, detail, ...about }) });
    for (const { blob } of files) await stored(blob);
    if (losesProtection(request.plan, files)) for (const file of request.files) if (file.guarded) notes.push({ code: 'unprotected', detail: file.name });
    send({ type: 'done', files, notes });
  } catch (error) {
    const problem = asProblem(error);
    send({ type: 'failed', problem: problem.code, detail: problem.detail });
  }
};
