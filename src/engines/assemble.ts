import { PDFDocument } from '@cantoo/pdf-lib';
import { rangeName, withExtension } from '../core/fileNames.ts';
import { assembleArgs, outlineUpdate, pageArgs, rotateArgs, type QpdfJson, type SourcePage } from '../core/qpdfArgs.ts';
import { splitBySize } from '../core/sizeSplit.ts';
import type { Bookmark, OutputDoc, Plan } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { fitA4 } from './fitA4.ts';
import { addImagePage } from './imagePdf.ts';
import { openImage } from './images.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import { openQpdf, type Qpdf } from './qpdf.ts';
import { OUT, Sources, checked, withRebuild } from './sources.ts';

async function buildOutput(qpdf: Qpdf, sources: Sources, output: OutputDoc): Promise<Uint8Array<ArrayBuffer>> {
  const blank = await sources.blanks(output.pages);
  const pages: SourcePage[] = [];
  let blanks = 0;
  for (const page of output.pages) {
    pages.push('blank' in page ? { path: blank!, page: (blanks += 1) } : { path: await sources.path(page.fileId), page: page.page });
  }
  const main = output.keepInfo ? pages[0]!.path : null;
  const primary = main === null ? null : { path: main, password: sources.passwords.get(main) ?? '' };
  qpdf.run(assembleArgs(primary, pageArgs(pages, sources.passwords), rotateArgs(output.pages), OUT));
  if (output.fitA4) qpdf.write(OUT, await fitA4(qpdf.read(OUT)));
  if (output.bookmarks.length) addBookmarks(qpdf, output.bookmarks);
  return qpdf.read(OUT);
}

function addBookmarks(qpdf: Qpdf, bookmarks: Bookmark[]): void {
  qpdf.run(['--json=2', '--json-key=pages', '--json-key=qpdf', OUT, '/info.json']);
  const json = JSON.parse(new TextDecoder().decode(qpdf.read('/info.json'))) as QpdfJson;
  qpdf.write('/change.json', new TextEncoder().encode(JSON.stringify(outlineUpdate(json, bookmarks))));
  qpdf.run([OUT, '--update-from-json=/change.json', '--object-streams=generate', '/marked.pdf']);
  qpdf.write(OUT, qpdf.read('/marked.pdf'));
  for (const path of ['/info.json', '/change.json', '/marked.pdf']) qpdf.remove(path);
}

export async function assemble(plan: Extract<Plan, { kind: 'assemble' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const qpdf = await openQpdf();
  const sources = new Sources(qpdf, files);
  return withRebuild(sources, report, async () => {
    const out: OutputFile[] = [];
    for (const output of plan.outputs) {
      report.progress(out.length, plan.outputs.length);
      out.push(await checked(output.name, await buildOutput(qpdf, sources, output), output.pages.length));
    }
    return out;
  });
}

export async function splitSize(plan: Extract<Plan, { kind: 'split-by-size' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const qpdf = await openQpdf();
  const sources = new Sources(qpdf, files);
  const path = await sources.path(plan.fileId);
  const cut = (from: number, to: number): Uint8Array<ArrayBuffer> => {
    qpdf.run(assembleArgs(null, pageArgs(Array.from({ length: to - from + 1 }, (_, i) => ({ path, page: from + i })), sources.passwords), [], OUT));
    return qpdf.read(OUT);
  };
  const ranges = await withRebuild(sources, report, async () => {
    const steps = splitBySize(plan.pageCount, plan.maxBytes);
    let step = steps.next();
    while (!step.done) {
      report.progress(step.value.from - 1, plan.pageCount);
      step = steps.next(cut(step.value.from, step.value.to).length);
    }
    return step.value;
  });
  const out: OutputFile[] = [];
  for (const { from, to } of ranges) {
    const file = await checked(rangeName(plan.baseName, [from, to], plan.pageCount), cut(from, to), to - from + 1);
    if (file.blob.size > plan.maxBytes) report.note('page-over-limit', file.name);
    out.push(file);
  }
  return out;
}

export async function imagesToPdf(plan: Extract<Plan, { kind: 'images-to-pdf' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const total = plan.outputs.reduce((sum, output) => sum + output.pages.length, 0);
  const out: OutputFile[] = [];
  let done = 0;
  for (const output of plan.outputs) {
    const pdf = await PDFDocument.create();
    for (const page of output.pages) {
      report.progress(done, total);
      const file = files.find((entry) => entry.id === page.fileId)!;
      await addImagePage(pdf, await openImage(await bytesOf(file.blob)), page.page, page.turn, plan.layout);
      done += 1;
    }
    out.push(await checked(withExtension(output.name, 'pdf'), new Uint8Array(await pdf.save()), output.pages.length));
  }
  return out;
}
