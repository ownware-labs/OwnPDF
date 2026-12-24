import { Problem } from '../core/errors.ts';
import { securityArgs } from '../core/qpdfArgs.ts';
import { salvage } from '../core/repair/salvage.ts';
import { judge } from '../core/repair/verdict.ts';
import type { FileFacts, Plan } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { flate } from './flate.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import { openQpdf } from './qpdf.ts';
import { OUT, checked } from './sources.ts';

/** Opens a file that has all the pages it names. The engine also opens files that lost pages, and it only fails later. */
async function openSound(bytes: Uint8Array<ArrayBuffer>, password: string): Promise<{ doc: PdfiumDoc; facts: FileFacts } | null> {
  let doc: PdfiumDoc | null = null;
  try {
    doc = await PdfiumDoc.open(bytes, password);
    return { doc, facts: doc.facts() };
  } catch (error) {
    doc?.close();
    if (error instanceof Problem && error.code === 'damaged') return null;
    throw error;
  }
}

/** Opens a PDF. When the engine cannot, the pages come from the parts that are left. */
export async function openOrRescue(bytes: Uint8Array<ArrayBuffer>, password: string): Promise<{ doc: PdfiumDoc; facts: FileFacts }> {
  const sound = await openSound(bytes, password);
  if (sound) return sound;
  const saved = salvage(bytes, flate);
  if (!saved) throw new Problem('damaged');
  const doc = await PdfiumDoc.open(saved.bytes, '');
  return { doc, facts: { ...doc.facts(), rescued: true } };
}

async function repairOne(name: string, file: JobFile, report: JobReport): Promise<OutputFile> {
  const bytes = await bytesOf(file.blob);
  const qpdf = await openQpdf();
  qpdf.write('/in.pdf', bytes);
  const health = qpdf.check('/in.pdf', file.password);
  const doc = (await openSound(bytes, file.password))?.doc;
  try {
    const saved = salvage(bytes, flate);
    const verdict = judge(health === 'good', doc?.pageCount ?? null, saved);
    if (!verdict) throw new Problem('damaged', file.name);
    const whole = verdict.use === 'whole';
    if (!whole) qpdf.write('/in.pdf', saved!.bytes);
    else if (health === 'bad') qpdf.write('/in.pdf', doc!.copy());
    qpdf.run(securityArgs({ path: '/in.pdf', password: whole ? file.password : '' }, null, OUT));
    const output = await checked(name, qpdf.read(OUT), whole ? doc!.pageCount : saved!.pages);
    for (const { code, ...about } of verdict.findings) report.note(code, file.name, about);
    return output;
  } finally {
    doc?.close();
  }
}

export async function repair({ outputs }: Extract<Plan, { kind: 'repair' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (const { fileId, name } of outputs) {
    if (outputs.length > 1) report.progress(out.length, outputs.length);
    out.push(await repairOne(name, files.find((file) => file.id === fileId)!, report));
  }
  return out;
}
