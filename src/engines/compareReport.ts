import { PDFDocument, type PDFEmbeddedPage } from '@cantoo/pdf-lib';
import { LIST_PAGE, reportOf, type ReportFile } from '../core/compare/report.ts';
import { formatPages } from '../core/ranges.ts';
import type { Plan } from '../core/types.ts';
import { COMPARE_WORDS } from '../i18n/compare.ts';
import { bytesOf } from './bytes.ts';
import { drawMarks } from './draw.ts';
import { flattenMarks } from './flatten.ts';
import { layOver } from './layOver.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import { openJobPdf } from './pictures.ts';
import { openQpdf } from './qpdf.ts';
import { OUT, checked, eachWhole } from './sources.ts';

/** Writes the report of the compare tool: a list of the changes, and the pages of both files side by side. */

/** Pages as pictures of the PDF kind: letters stay letters. The key is the page number. */
async function embedded(pdf: PDFDocument, file: OutputFile, pages: number[]): Promise<Map<number, PDFEmbeddedPage>> {
  const source = await PDFDocument.load(await bytesOf(file.blob), { updateMetadata: false });
  const boxes = source.getPages().map((page) => {
    // A reader shows only the part of the crop box that lies on the paper.
    const [crop, paper] = [page.getCropBox(), page.getMediaBox()];
    const [left, bottom] = [Math.max(crop.x, paper.x), Math.max(crop.y, paper.y)];
    return { left, bottom, right: Math.min(crop.x + crop.width, paper.x + paper.width), top: Math.min(crop.y + crop.height, paper.y + paper.height) };
  });
  const list = await pdf.embedPages(source.getPages(), boxes);
  return new Map(pages.map((page, i) => [page, list[i]!]));
}

async function factsOf(files: JobFile[], id: string): Promise<ReportFile> {
  const doc = await openJobPdf(files, id);
  const pages = Array.from({ length: doc.pageCount }, (_, i) => doc.pageSize(i + 1));
  doc.close();
  return { name: files.find((file) => file.id === id)!.name, pages };
}

export async function writeReport({ outputs }: Extract<Plan, { kind: 'compare' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const [{ name, old, new: now, comparison, every, lang }] = outputs;
  const { lists, sheets, marks } = reportOf(comparison, { old: await factsOf(files, old), new: await factsOf(files, now) }, COMPARE_WORDS[lang], every);
  const wanted = [{ fileId: old, name: 'old', pages: sheets.flatMap(({ pair }) => pair.old ?? []) }, { fileId: now, name: 'new', pages: sheets.flatMap(({ pair }) => pair.new ?? []) }].filter(({ pages }) => pages.length > 0);
  // Only the pages of the report are needed, each one upright and with its form answers and comments as a part of the page.
  const parts = await eachWhole(wanted, files, report, async (qpdf, path, { pages, name: side }) => {
    qpdf.write('/flat.pdf', flattenMarks(qpdf, path));
    qpdf.run(['/flat.pdf', '--pages', '/flat.pdf', formatPages(pages), '--', '/part.pdf']);
    qpdf.run(['/part.pdf', '--flatten-rotation', OUT]);
    return checked(side, qpdf.read(OUT), pages.length);
  });
  const pdf = await PDFDocument.create();
  const [olds, news] = await Promise.all((['old', 'new'] as const).map((side) => {
    const part = parts.find((entry) => entry.name === side);
    return part ? embedded(pdf, part, wanted.find((entry) => entry.name === side)!.pages) : new Map<number, PDFEmbeddedPage>();
  }));
  for (let i = 0; i < lists; i += 1) pdf.addPage([LIST_PAGE.width, LIST_PAGE.height]);
  for (const sheet of sheets) {
    const page = pdf.addPage([sheet.width, sheet.height]);
    const put = (picture: PDFEmbeddedPage | undefined, size: { width: number; height: number } | null, x: number) => {
      if (picture && size) page.drawPage(picture, { x, y: sheet.height - sheet.y - size.height, ...size });
    };
    put(olds!.get(sheet.pair.old ?? 0), sheet.old, sheet.width - sheet.x - (sheet.new ?? sheet.old!).width);
    put(news!.get(sheet.pair.new ?? 0), sheet.new, sheet.x);
  }
  const qpdf = await openQpdf();
  qpdf.write('/sheets.pdf', new Uint8Array(await pdf.save()));
  const layer = await drawMarks(marks, pdf.getPages().map((page) => page.getSize()), [], '?');
  return [await checked(name, layOver(qpdf, '/sheets.pdf', layer.bytes, layer.pages, false), lists + sheets.length)];
}
