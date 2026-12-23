import { PDFDocument } from '@cantoo/pdf-lib';
import { Problem } from '../core/errors.ts';
import { rangeName, withExtension } from '../core/fileNames.ts';
import { assembleArgs, outlineUpdate, pageArgs, rotateArgs, type QpdfJson, type SourcePage } from '../core/qpdfArgs.ts';
import { splitBySize } from '../core/sizeSplit.ts';
import type { Bookmark, OutputDoc, PageRef, Plan } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { fitA4 } from './fitA4.ts';
import { addImagePage, imageToPdf } from './imagePdf.ts';
import { openImage } from './images.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import { openQpdf, type Qpdf } from './qpdf.ts';

const OUT = '/out.pdf';

/** Opens the new file with a second engine and counts its pages before the user gets it. */
async function checked(name: string, bytes: Uint8Array<ArrayBuffer>, pages: number): Promise<OutputFile> {
  const doc = await PdfiumDoc.open(bytes, '').catch(() => { throw new Problem('check-failed', name); });
  const found = doc.pageCount;
  doc.close();
  if (found !== pages) throw new Problem('check-failed', name);
  return { name, blob: new Blob([bytes], { type: 'application/pdf' }), pages };
}

/** Puts each source file into the file system of qpdf once, as a PDF. */
class Sources {
  readonly passwords = new Map<string, string>();
  private readonly paths = new Map<string, string>();
  private readonly qpdf: Qpdf;
  private readonly files: ReadonlyMap<string, JobFile>;

  constructor(qpdf: Qpdf, files: JobFile[]) {
    this.qpdf = qpdf;
    this.files = new Map(files.map((file) => [file.id, file]));
  }

  async path(id: string): Promise<string> {
    const known = this.paths.get(id);
    if (known) return known;
    const file = this.files.get(id)!;
    const path = `/in-${this.paths.size}.pdf`;
    const bytes = await bytesOf(file.blob);
    this.qpdf.write(path, file.kind === 'image' ? await imageToPdf(bytes) : bytes);
    this.paths.set(id, path);
    this.passwords.set(path, file.password);
    return path;
  }

  /** Finds the source files that qpdf cannot read and lets PDFium write each one again. Returns the names. */
  async rebuildDamaged(): Promise<string[]> {
    const names: string[] = [];
    for (const [id, path] of this.paths) {
      const file = this.files.get(id)!;
      if (file.kind !== 'pdf' || this.qpdf.canRead(path, file.password)) continue;
      const doc = await PdfiumDoc.open(await bytesOf(file.blob), file.password);
      try {
        this.qpdf.write(path, doc.copy());
      } finally {
        doc.close();
      }
      names.push(file.name);
    }
    return names;
  }

  /** Blank pages for one output, all in one small file. */
  async blanks(pages: PageRef[]): Promise<string | null> {
    const sizes = pages.flatMap((page) => ('blank' in page ? [page.blank] : []));
    if (!sizes.length) return null;
    const pdf = await PDFDocument.create();
    for (const size of sizes) pdf.addPage([size.width, size.height]);
    this.qpdf.write('/blank.pdf', await pdf.save());
    return '/blank.pdf';
  }
}

/** This build of qpdf stops at a broken index, which PDFium can rebuild. So a damaged file gets a second chance. */
async function withRebuild<T>(sources: Sources, report: JobReport, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof Problem) || error.code !== 'damaged') throw error;
    const names = await sources.rebuildDamaged();
    if (!names.length) throw error;
    const result = await work();
    for (const name of names) report.note('rebuilt', name);
    return result;
  }
}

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
