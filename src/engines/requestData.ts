import type { WrappedPdfiumModule } from '@embedpdf/pdfium';
import { MAX_BYTES, readRequest } from '../core/request/file.ts';
import { REQUEST_FILE, type SignRequest } from '../core/request/request.ts';
import type { PageFacts } from '../core/types.ts';

/** Finds the signature request in an open PDF. */

/** More attached files than this are not from this app. */
const MOST_FILES = 1000;

/** What PdfiumDoc lends for the reading. */
export interface RequestSource {
  lib: WrappedPdfiumModule;
  doc: number;
  pages: PageFacts[];
  withPage: (page: number, work: (handle: number) => void) => void;
  readBuffer: (fill: (at: number, length: number) => number) => Uint8Array;
}

const wide = (bytes: Uint8Array): string => new TextDecoder('utf-16le').decode(bytes).replace(/\0+$/, '');

function dataOf({ lib, doc, readBuffer }: RequestSource): string | null {
  const count = Math.min(lib.FPDFDoc_GetAttachmentCount(doc), MOST_FILES);
  for (let i = 0; i < count; i += 1) {
    const file = lib.FPDFDoc_GetAttachment(doc, i);
    if (!file || wide(readBuffer((at, length) => lib.FPDFAttachment_GetName(file, at, length))) !== REQUEST_FILE) continue;
    const size = lib.pdfium.wasmExports.malloc(4);
    const known = lib.FPDFAttachment_GetFile(file, 0, 0, size);
    const length = known ? lib.pdfium.getValue(size, 'i32') : 0;
    const bytes = length > 0 && length <= MAX_BYTES ? readBuffer((at) => (at && !lib.FPDFAttachment_GetFile(file, at, length, size) ? 0 : length)) : new Uint8Array();
    lib.pdfium.wasmExports.free(size);
    return new TextDecoder().decode(bytes);
  }
  return null;
}

/** The names of the comments in the file, with their pages. */
function namesOf({ lib, pages, withPage, readBuffer }: RequestSource): Map<string, number> {
  const out = new Map<string, number>();
  for (const page of pages.keys()) {
    withPage(page + 1, (handle) => {
      for (let i = lib.FPDFPage_GetAnnotCount(handle) - 1; i >= 0; i -= 1) {
        const comment = lib.FPDFPage_GetAnnot(handle, i);
        if (!comment) continue;
        const name = wide(readBuffer((at, length) => lib.FPDFAnnot_GetStringValue(comment, 'NM', at, length)));
        if (name) out.set(name, page + 1);
        lib.FPDFPage_CloseAnnot(comment);
      }
    });
  }
  return out;
}

/** Nothing: the file has no request. */
export function requestIn(source: RequestSource): SignRequest | 'broken' | undefined {
  const text = dataOf(source);
  return text === null ? undefined : readRequest(text, source.pages, namesOf(source));
}
