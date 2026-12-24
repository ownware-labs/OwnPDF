import { Problem } from '../core/errors.ts';
import { sniffFormat } from '../core/fileKinds.ts';
import type { FileFacts } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { asProblem } from './failure.ts';
import { imageFacts, openImage, type OpenImage } from './images.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { ViewReply, ViewRequest, ViewValue } from './protocol.ts';

/** Keeps the open files and draws their pages for the screen. It never writes a file. */

const pdfs = new Map<string, PdfiumDoc>();
const images = new Map<string, OpenImage>();

function close(id: string): void {
  pdfs.get(id)?.close();
  pdfs.delete(id);
  images.delete(id);
}

async function open(id: string, blob: Blob, password: string): Promise<FileFacts> {
  if (!blob.size) throw new Problem('empty-file');
  if (blob.size > 2_000_000_000) throw new Problem('too-large');
  const bytes = await bytesOf(blob);
  const format = sniffFormat(bytes.subarray(0, 1100));
  if (!format) throw new Problem('unsupported');
  if (format === 'pdf') {
    // The old copy stays open until the new one works: a wrong owner password must not lose the file.
    const doc = await PdfiumDoc.open(bytes, password);
    close(id);
    pdfs.set(id, doc);
    return doc.facts();
  }
  const image = await openImage(bytes);
  const facts = await imageFacts(image);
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

async function answer(request: ViewRequest): Promise<ViewValue> {
  if (request.type === 'open') return open(request.id, request.blob, request.password);
  if (request.type === 'thumb') return thumb(request.id, request.page, request.width);
  if (request.type === 'fields') return pdfs.get(request.id)?.fields() ?? [];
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
