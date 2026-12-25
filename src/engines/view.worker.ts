import { blocksOf, groundOf, type TextBlock } from '../core/edit/blocks.ts';
import { Problem } from '../core/errors.ts';
import { documentPage, fileFormat, hasPages, kindOf } from '../core/fileKinds.ts';
import type { Letter } from '../core/layout/page.ts';
import type { FileFacts } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { comparePictures, compareText } from './compare.ts';
import { asProblem } from './failure.ts';
import { imageFacts, openImage, type OpenImage } from './images.ts';
import type { PdfiumDoc } from './pdfium.ts';
import type { OpenRequest, Unpacked, ViewReply, ViewRequest, ViewValue } from './protocol.ts';
import { openOrRescue } from './repair.ts';
import { checkDocument, unpackFiles } from './unpack.ts';

/** Keeps the open files and draws their pages for the screen. It never writes a file. */

const pdfs = new Map<string, PdfiumDoc>();
const images = new Map<string, OpenImage>();
/** Copies in which answers and comments are a part of the page. "done" are the pages where this has happened. */
const flat = new Map<string, { doc: PdfiumDoc; done: Set<number> }>();

function close(id: string): void {
  pdfs.get(id)?.close();
  pdfs.delete(id);
  flat.get(id)?.doc.close();
  flat.delete(id);
  images.delete(id);
}

async function open({ id, name, blob, password }: OpenRequest): Promise<FileFacts | Unpacked> {
  if (!blob.size) throw new Problem('empty-file');
  if (blob.size > 2_000_000_000) throw new Problem('too-large');
  const bytes = await bytesOf(blob);
  const format = fileFormat(bytes, name);
  if (!format) throw new Problem('unsupported');
  if (format === 'damaged') throw new Problem('damaged');
  if (format === 'locked') throw new Problem('office-locked');
  if (format === 'zip') return unpackFiles(bytes);
  if (format === 'pdf') {
    // The old copy stays open until the new one works: a wrong owner password must not lose the file.
    const { doc, facts } = await openOrRescue(bytes, password);
    close(id);
    pdfs.set(id, doc);
    return facts;
  }
  const kind = kindOf(format);
  if (!hasPages(kind)) {
    checkDocument(bytes, format);
    close(id);
    return { kind, format, pages: [documentPage(kind)], guard: 'none', printable: true };
  }
  const image = await openImage(bytes);
  const facts = await imageFacts(image, format);
  close(id);
  images.set(id, image);
  return facts;
}

async function thumb(id: string, page: number, width: number): Promise<ImageBitmap | null> {
  const doc = pdfs.get(id);
  if (doc) {
    const size = doc.pageSize(page);
    return createImageBitmap(await doc.render(page, width / size.width));
  }
  const image = images.get(id);
  if (!image) return null;
  const full = await image.bitmap(page);
  if (full.width <= width) return full;
  const small = await createImageBitmap(full, { resizeWidth: width, resizeQuality: 'high' });
  full.close();
  return small;
}

async function letters(id: string, page: number): Promise<Letter[]> {
  const doc = pdfs.get(id);
  if (!doc) return [];
  if (!doc.hasMarks(page)) return doc.text(page).letters;
  const copy = flat.get(id) ?? { doc: await doc.twin(), done: new Set() };
  flat.set(id, copy);
  if (!copy.done.has(page)) copy.doc.flattenPage(page);
  copy.done.add(page);
  return copy.doc.text(page).letters;
}

async function blocks(id: string, page: number): Promise<TextBlock[]> {
  const doc = pdfs.get(id);
  if (!doc) return [];
  const image = await doc.render(page, 1, 'comments');
  return blocksOf(doc.text(page), (area) => groundOf(image, area, 1));
}

async function answer(request: ViewRequest): Promise<ViewValue> {
  if (request.type === 'open') return open(request);
  if (request.type === 'thumb') return thumb(request.id, request.page, request.width);
  if (request.type === 'letters') return letters(request.id, request.page);
  if (request.type === 'blocks') return blocks(request.id, request.page);
  if (request.type === 'fields') return pdfs.get(request.id)?.fields() ?? [];
  if (request.type === 'open-key') return (await import('./certificates.ts')).openCertificate(await bytesOf(request.blob), request.password);
  if (request.type === 'make-key') return (await import('./certificates.ts')).makeCertificate(request.name, request.password);
  if (request.type === 'signatures') return (await import('./signatures.ts')).readSignatures(request.blob, request.password, request.guarded);
  if (request.type === 'compare' || request.type === 'look') {
    const [old, now] = [pdfs.get(request.id), pdfs.get(request.other)];
    // The user can remove a file while the work waits.
    if (!old || !now) return null;
    return request.type === 'compare' ? compareText(old, now) : comparePictures(old, request.page, now, request.otherPage);
  }
  close(request.id);
  return null;
}

let queue: Promise<void> = Promise.resolve();
self.onmessage = (event: MessageEvent<ViewRequest>) => {
  queue = queue.then(async () => {
    const { call } = event.data;
    let reply: ViewReply;
    try {
      reply = { call, value: await answer(event.data) };
    } catch (error) {
      const problem = asProblem(error);
      reply = { call, problem: problem.code, detail: problem.detail };
    }
    const moved = 'value' in reply && reply.value instanceof ImageBitmap ? [reply.value] : [];
    self.postMessage(reply, { transfer: moved });
  });
};
