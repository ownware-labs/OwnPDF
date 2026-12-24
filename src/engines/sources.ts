import { PDFDocument } from '@cantoo/pdf-lib';
import { Problem } from '../core/errors.ts';
import { wholeArgs, type SourceFile } from '../core/qpdfArgs.ts';
import type { FileOutput, PageRef } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { imageToPdf } from './imagePdf.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import { openQpdf, type Qpdf } from './qpdf.ts';

export const OUT = '/out.pdf';

/** Opens the new file with a second engine and counts its pages before the user gets it. */
export async function checked(name: string, bytes: Uint8Array<ArrayBuffer>, pages: number, password = ''): Promise<OutputFile> {
  const doc = await PdfiumDoc.open(bytes, password).catch(() => { throw new Problem('check-failed', name); });
  const found = doc.pageCount;
  doc.close();
  if (found !== pages) throw new Problem('check-failed', name);
  return { name, blob: new Blob([bytes], { type: 'application/pdf' }), pages, password };
}

/** Puts each source file into the file system of qpdf once, as a PDF. */
export class Sources {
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
export async function withRebuild<T>(sources: Sources, report: JobReport, work: () => Promise<T>): Promise<T> {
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

/** Runs one step for each file and gives it the file inside qpdf. A damaged file is rebuilt first. */
export async function eachFile<O extends FileOutput>(outputs: O[], files: JobFile[], report: JobReport, work: (qpdf: Qpdf, source: SourceFile, output: O, file: JobFile) => Promise<OutputFile>): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (const output of outputs) {
    if (outputs.length > 1) report.progress(out.length, outputs.length);
    // Each file gets a fresh engine, so the memory of the last one comes back.
    const qpdf = await openQpdf();
    const sources = new Sources(qpdf, files);
    const file = files.find((entry) => entry.id === output.fileId)!;
    out.push(await withRebuild(sources, report, async () => work(qpdf, { path: await sources.path(file.id), password: file.password }, output, file)));
  }
  return out;
}

/** The same, for steps that need the file without its password and with complete pages. */
export const eachWhole = <O extends FileOutput>(outputs: O[], files: JobFile[], report: JobReport, work: (qpdf: Qpdf, path: string, output: O, file: JobFile) => Promise<OutputFile>): Promise<OutputFile[]> =>
  eachFile(outputs, files, report, (qpdf, source, output, file) => {
    qpdf.run(wholeArgs(source, '/whole.pdf'));
    return work(qpdf, '/whole.pdf', output, file);
  });
