import { zipSync, strToU8, type Zippable } from 'fflate';
import { Problem, type ProblemCode } from '../core/errors.ts';
import { docxParts } from '../core/export/docx.ts';
import { markdown } from '../core/export/markdown.ts';
import { isSolid, isWhite } from '../core/export/pixels.ts';
import { pptxParts } from '../core/export/pptx.ts';
import { flowText, placedText } from '../core/export/text.ts';
import { missingText, usedPages, type ExportFormat, type ExportTarget } from '../core/export/target.ts';
import { sheetsOf, xlsxParts } from '../core/export/xlsx.ts';
import type { Parts } from '../core/export/xml.ts';
import { fingerprint, jpegChannels } from '../core/jpeg.ts';
import { rowsOf } from '../core/layout/lines.ts';
import type { PageText } from '../core/layout/page.ts';
import { flowOf, storyOf, type Story } from '../core/layout/story.ts';
import type { Plan } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { encode } from './images.ts';
import type { PdfiumDoc } from './pdfium.ts';
import { openJobPdf } from './pictures.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';

/** Reads the text of a PDF with its places and writes it as another kind of file. */

const OPEN_XML = 'application/vnd.openxmlformats-officedocument';
const TYPES: Record<ExportFormat, string> = {
  txt: 'text/plain', md: 'text/markdown', docx: `${OPEN_XML}.wordprocessingml.document`, xlsx: `${OPEN_XML}.spreadsheetml.sheet`, pptx: `${OPEN_XML}.presentationml.presentation`,
};
/** Pixels for one point, and the longest side of a picture. */
const SHARP = 2;
const SHARPEST = 4;
const LONGEST = 3000;

type Files = Record<string, Uint8Array>;

/** Pictures are already small. Text gets much smaller. */
function packed(parts: Parts, media: Files): Uint8Array<ArrayBuffer> {
  const entries: Zippable = Object.fromEntries(Object.entries(parts).map(([name, text]) => [name, strToU8(text)]));
  for (const [name, bytes] of Object.entries(media)) entries[name] = [bytes, { level: 0 }];
  return zipSync(entries, { level: 6 }) as Uint8Array<ArrayBuffer>;
}

/** The pictures that the story uses. The same picture is saved only once. */
async function storyPictures(doc: PdfiumDoc, story: Story, step: (page: number) => void): Promise<{ names: Map<string, string>; media: Files }> {
  const names = new Map<string, string>();
  const media: Files = {};
  const known = new Map<string, string>();
  for (const [i, page] of story.pages.entries()) {
    step(i + 1);
    const wanted = page.blocks.flatMap((block) => (block.kind === 'picture' ? [block.spot] : []));
    const spots = wanted.length ? doc.pictureSpots(i + 1) : [];
    for (const number of wanted) {
      const spot = spots[number]!;
      const scale = Math.min(SHARPEST, Math.max(1, spot.width / Math.max(1, spot.shown.width)), LONGEST / Math.max(spot.shown.width, spot.shown.height));
      const seen = doc.seenPicture(spot, scale);
      if (!seen) continue;
      const jpeg = seen.upright && isSolid(seen.image) ? doc.jpegHead(spot) : new Uint8Array();
      const stored = [1, 3].includes(jpegChannels(jpeg));
      const bytes = stored ? jpeg : await bytesOf(await encode(seen.image, 'image/png'));
      const mark = fingerprint(bytes);
      const name = known.get(mark) ?? `image${known.size + 1}.${stored ? 'jpg' : 'png'}`;
      known.set(mark, name);
      media[`word/media/${name}`] = bytes;
      names.set(`${i}:${number}`, name);
    }
  }
  return { names, media };
}

/** Each page without its text, as the background of a slide. */
async function pagePictures(doc: PdfiumDoc, pages: PageText[], step: (page: number) => void): Promise<{ names: (string | null)[]; media: Files }> {
  const names: (string | null)[] = [];
  const media: Files = {};
  for (const [i, { width, height, pictures }] of pages.entries()) {
    step(i + 1);
    const image = await doc.render(i + 1, Math.min(SHARP, LONGEST / Math.max(width, height)), 'text');
    const name = isWhite(image) ? null : `page${i + 1}.${pictures.length ? 'jpg' : 'png'}`;
    if (name) media[`ppt/media/${name}`] = await bytesOf(await encode(image, pictures.length ? 'image/jpeg' : 'image/png'));
    names.push(name);
  }
  return { names, media };
}

async function write(target: ExportTarget, doc: PdfiumDoc, pages: PageText[], step: (page: number) => void): Promise<Uint8Array<ArrayBuffer> | string> {
  switch (target.format) {
    case 'txt': return target.layout === 'places' ? pages.map((page) => placedText(page, rowsOf(page.letters, []))).join('\n\f\n') : flowText(flowOf(storyOf(pages, target)));
    case 'md': return markdown(flowOf(storyOf(pages, target)));
    case 'docx': {
      const story = storyOf(pages, target);
      const { names, media } = await storyPictures(doc, story, step);
      return packed(docxParts(story, target, names), media);
    }
    case 'xlsx': {
      const sheets = sheetsOf(storyOf(pages, { withoutEdges: true }), target.sheets, target.names);
      if (!sheets.length) throw new Problem('no-tables');
      return packed(xlsxParts(sheets), {});
    }
    case 'pptx': {
      const { names, media } = await pagePictures(doc, pages, step);
      return packed(pptxParts(storyOf(pages, { withoutEdges: false }), names), media);
    }
  }
}

async function exportFile(target: ExportTarget, doc: PdfiumDoc, name: string, progress: (share: number) => void, note: (code: ProblemCode) => void): Promise<OutputFile> {
  const count = doc.pageCount;
  const pages = usedPages(Array.from({ length: count }, (_, i) => {
    progress((0.5 * i) / count);
    return doc.text(i + 1);
  }), target.format);
  const missing = missingText(pages, target.format);
  if (missing?.stop) throw new Problem(missing.code);
  const body = await write(target, doc, pages, (page) => progress(0.5 + (0.5 * page) / count));
  if (missing) note(missing.code);
  return { name, blob: new Blob([body], { type: TYPES[target.format] }), pages: null };
}

const SKIPPED: ReadonlySet<ProblemCode> = new Set(['no-text', 'no-tables']);

export async function exportFiles(plan: Extract<Plan, { kind: 'export' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const total = plan.outputs.length;
  const out: OutputFile[] = [];
  let first: Problem | null = null;
  for (const [i, { fileId, name }] of plan.outputs.entries()) {
    const source = files.find((file) => file.id === fileId)!.name;
    const note = (code: ProblemCode) => report.note(code, source);
    const doc = await openJobPdf(files, fileId);
    try {
      out.push(await exportFile(plan.target, doc, name, (share) => report.progress(Math.round((i + share) * 1000), total * 1000), note));
    } catch (error) {
      // One scan among many files does not stop the others.
      if (!(error instanceof Problem) || !SKIPPED.has(error.code)) throw error;
      first ??= new Problem(error.code, total > 1 ? source : '');
      note(error.code);
    } finally {
      doc.close();
    }
  }
  if (!out.length && first) throw first;
  return out;
}
