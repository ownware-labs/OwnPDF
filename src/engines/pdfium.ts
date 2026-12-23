import { init, type WrappedPdfiumModule } from '@embedpdf/pdfium';
import wasmUrl from '@embedpdf/pdfium/pdfium.wasm?url';
import { canPrint, guardOf } from '../core/access.ts';
import { Problem } from '../core/errors.ts';
import type { FileFacts, PageFacts } from '../core/types.ts';
import { fontWasMissed, installFont, loadFont } from './cjkFont.ts';

const ERROR_PASSWORD = 4;
const RENDER_ANNOTATIONS = 0x01;
const RENDER_RGBA = 0x10;
const FORMAT_BGRA = 4;
const OBJECT_IMAGE = 3;
const OBJECT_FORM = 5;
const MAX_SIDE = 16_384;
const MAX_PIXELS = 200_000_000;

export interface Picture { width: number; height: number; jpeg: Uint8Array<ArrayBuffer> | null; pixels: () => ImageData }

let loading: Promise<WrappedPdfiumModule> | null = null;

async function load(): Promise<WrappedPdfiumModule> {
  const response = await fetch(wasmUrl);
  const pdfium = await init({ wasmBinary: await response.arrayBuffer() });
  pdfium.PDFiumExt_Init();
  installFont(pdfium);
  return pdfium;
}

/** The memory of PDFium. Ask for it each time: it moves when it grows. */
const heap = (lib: WrappedPdfiumModule): Uint8Array => (lib.pdfium as unknown as { HEAPU8: Uint8Array }).HEAPU8;

export const getPdfium = (): Promise<WrappedPdfiumModule> => (loading ??= load());

/** One open document. Call close() when it is no longer needed: its memory is outside the reach of JavaScript. */
export class PdfiumDoc {
  readonly pageCount: number;
  private readonly lib: WrappedPdfiumModule;
  private readonly data: number;
  private readonly length: number;
  private readonly password: string;
  private doc = 0;
  private formInfo = 0;
  private form = 0;
  private needsFont = false;

  private constructor(lib: WrappedPdfiumModule, data: number, length: number, password: string) {
    this.lib = lib;
    this.data = data;
    this.length = length;
    this.password = password;
    this.pageCount = this.start();
  }

  private start(): number {
    const { lib } = this;
    this.doc = lib.FPDF_LoadMemDocument(this.data, this.length, this.password);
    const locked = !this.doc && lib.FPDF_GetLastError() === ERROR_PASSWORD;
    const count = this.doc ? lib.FPDF_GetPageCount(this.doc) : 0;
    if (count < 1) {
      if (this.doc) lib.FPDF_CloseDocument(this.doc);
      lib.pdfium.wasmExports.free(this.data);
      throw new Problem(locked ? (this.password ? 'wrong-password' : 'locked') : 'damaged');
    }
    this.formInfo = lib.PDFiumExt_OpenFormFillInfo();
    this.form = lib.PDFiumExt_InitFormFillEnvironment(this.doc, this.formInfo);
    lib.FPDF_SetFormFieldHighlightAlpha(this.form, 0);
    return count;
  }

  private stop(): void {
    this.lib.PDFiumExt_ExitFormFillEnvironment(this.form);
    this.lib.PDFiumExt_CloseFormFillInfo(this.formInfo);
    this.lib.FPDF_CloseDocument(this.doc);
    this.doc = 0;
  }

  static async open(bytes: Uint8Array, password: string): Promise<PdfiumDoc> {
    const lib = await getPdfium();
    const data = lib.pdfium.wasmExports.malloc(bytes.length);
    if (!data) throw new Problem('out-of-memory');
    heap(lib).set(bytes, data);
    return new PdfiumDoc(lib, data, bytes.length, password);
  }

  close(): void {
    if (!this.doc) return;
    this.stop();
    this.lib.pdfium.wasmExports.free(this.data);
  }

  /** Writes the whole file again, with a new index. */
  copy(): Uint8Array<ArrayBuffer> {
    const { malloc, free } = this.lib.pdfium.wasmExports;
    const writer = this.lib.PDFiumExt_OpenFileWriter();
    try {
      const size = this.lib.PDFiumExt_SaveAsCopy(this.doc, writer) ? this.lib.PDFiumExt_GetFileWriterSize(writer) : 0;
      const at = size ? malloc(size) : 0;
      if (!at) throw new Problem('damaged');
      this.lib.PDFiumExt_GetFileWriterData(writer, at, size);
      const bytes = heap(this.lib).slice(at, at + size);
      free(at);
      return bytes as Uint8Array<ArrayBuffer>;
    } finally {
      this.lib.PDFiumExt_CloseFileWriter(writer);
    }
  }

  facts(): FileFacts {
    const protection = {
      encrypted: this.lib.EPDF_IsEncrypted(this.doc), ownerUnlocked: this.lib.EPDF_IsOwnerUnlocked(this.doc),
      permissions: this.lib.FPDF_GetDocPermissions(this.doc),
    };
    return { kind: 'pdf', pages: this.pageSizes(), guard: guardOf(protection), printable: canPrint(protection) };
  }

  private pageSizes(): PageFacts[] {
    const size = this.lib.pdfium.wasmExports.malloc(8);
    try {
      return Array.from({ length: this.pageCount }, (_, i) => {
        if (!this.lib.FPDF_GetPageSizeByIndexF(this.doc, i, size)) throw new Problem('damaged', `page ${i + 1}`);
        return { width: this.lib.pdfium.getValue(size, 'float'), height: this.lib.pdfium.getValue(size + 4, 'float') };
      });
    } finally {
      this.lib.pdfium.wasmExports.free(size);
    }
  }

  pageSize(page: number): PageFacts {
    return this.withPage(page, (handle) => ({ width: this.lib.FPDF_GetPageWidthF(handle), height: this.lib.FPDF_GetPageHeightF(handle) }));
  }

  private withPage<T>(page: number, work: (handle: number) => T): T {
    const handle = this.lib.FPDF_LoadPage(this.doc, page - 1);
    if (!handle) throw new Problem('damaged', `page ${page}`);
    try {
      return work(handle);
    } finally {
      this.lib.FPDF_ClosePage(handle);
    }
  }

  /** Draws a page on white. The scale is in pixels for one PDF point. */
  async render(page: number, scale: number): Promise<ImageData> {
    for (;;) {
      if (!this.doc) throw new Problem('job-failed', 'closed');
      const image = this.draw(page, scale);
      this.needsFont = fontWasMissed() || this.needsFont;
      if (!this.needsFont) return image;
      await loadFont();
      // PDFium remembers a missing font for as long as the document is open. Another call may have opened it again already.
      if (this.needsFont && this.doc) {
        this.stop();
        this.start();
        this.needsFont = false;
      }
    }
  }

  private draw(page: number, scale: number): ImageData {
    return this.withPage(page, (handle) => {
      const width = Math.max(1, Math.round(this.lib.FPDF_GetPageWidthF(handle) * scale));
      const height = Math.max(1, Math.round(this.lib.FPDF_GetPageHeightF(handle) * scale));
      if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) throw new Problem('page-too-big', `page ${page}`);
      const bitmap = this.lib.FPDFBitmap_CreateEx(width, height, FORMAT_BGRA, 0, 0);
      if (!bitmap) throw new Problem('out-of-memory');
      try {
        this.lib.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
        this.lib.FPDF_RenderPageBitmap(bitmap, handle, 0, 0, width, height, 0, RENDER_ANNOTATIONS | RENDER_RGBA);
        // The call above leaves out form fields and their values.
        this.lib.FPDF_FFLDraw(this.form, bitmap, handle, 0, 0, width, height, 0, RENDER_ANNOTATIONS | RENDER_RGBA);
        const at = this.lib.FPDFBitmap_GetBuffer(bitmap);
        return new ImageData(new Uint8ClampedArray(heap(this.lib).slice(at, at + width * height * 4).buffer), width, height);
      } finally {
        this.lib.FORM_OnBeforeClosePage(handle, this.form);
        this.lib.FPDFBitmap_Destroy(bitmap);
      }
    });
  }

  /** Visits each picture on a page, also inside groups. The picture is only valid during the visit. */
  async eachPicture(page: number, visit: (picture: Picture) => Promise<void>): Promise<void> {
    const handle = this.lib.FPDF_LoadPage(this.doc, page - 1);
    if (!handle) throw new Problem('damaged', `page ${page}`);
    try {
      const count = this.lib.FPDFPage_CountObjects(handle);
      for (let i = 0; i < count; i += 1) await this.visitObject(this.lib.FPDFPage_GetObject(handle, i), visit, 0);
    } finally {
      this.lib.FPDF_ClosePage(handle);
    }
  }

  private async visitObject(object: number, visit: (picture: Picture) => Promise<void>, depth: number): Promise<void> {
    const type = this.lib.FPDFPageObj_GetType(object);
    if (type === OBJECT_FORM && depth < 8) {
      const count = this.lib.FPDFFormObj_CountObjects(object);
      for (let i = 0; i < count; i += 1) await this.visitObject(this.lib.FPDFFormObj_GetObject(object, i), visit, depth + 1);
    }
    if (type !== OBJECT_IMAGE) return;
    const size = this.lib.pdfium.wasmExports.malloc(8);
    const known = this.lib.FPDFImageObj_GetImagePixelSize(object, size, size + 4);
    const [width, height] = [this.lib.pdfium.getValue(size, 'i32'), this.lib.pdfium.getValue(size + 4, 'i32')];
    this.lib.pdfium.wasmExports.free(size);
    if (known) await visit({ width, height, jpeg: this.rawJpeg(object), pixels: () => this.imagePixels(object) });
  }

  /** The original JPEG file, when the picture is stored as one. */
  private rawJpeg(object: number): Uint8Array<ArrayBuffer> | null {
    if (this.lib.FPDFImageObj_GetImageFilterCount(object) !== 1) return null;
    const filter = this.readBuffer((at, length) => this.lib.FPDFImageObj_GetImageFilter(object, 0, at, length));
    if (!new TextDecoder().decode(filter).startsWith('DCTDecode')) return null;
    return this.readBuffer((at, length) => this.lib.FPDFImageObj_GetImageDataRaw(object, at, length));
  }

  /** PDFium functions return the needed length first, then fill a buffer of that length. */
  private readBuffer(fill: (at: number, length: number) => number): Uint8Array<ArrayBuffer> {
    const length = fill(0, 0);
    if (!length) return new Uint8Array();
    const at = this.lib.pdfium.wasmExports.malloc(length);
    if (!at) throw new Problem('out-of-memory');
    fill(at, length);
    const bytes = heap(this.lib).slice(at, at + length);
    this.lib.pdfium.wasmExports.free(at);
    return bytes as Uint8Array<ArrayBuffer>;
  }

  private imagePixels(object: number): ImageData {
    const bitmap = this.lib.FPDFImageObj_GetBitmap(object);
    if (!bitmap) throw new Problem('damaged', 'picture');
    try {
      const [width, height] = [this.lib.FPDFBitmap_GetWidth(bitmap), this.lib.FPDFBitmap_GetHeight(bitmap)];
      const stride = this.lib.FPDFBitmap_GetStride(bitmap);
      const format = this.lib.FPDFBitmap_GetFormat(bitmap);
      const at = this.lib.FPDFBitmap_GetBuffer(bitmap);
      const source = heap(this.lib).subarray(at, at + stride * height);
      const step = format === 1 ? 1 : format === 2 ? 3 : 4;
      const out = new Uint8ClampedArray(width * height * 4);
      for (let y = 0, to = 0; y < height; y += 1) {
        for (let from = y * stride, x = 0; x < width; x += 1, from += step, to += 4) {
          out[to] = source[step === 1 ? from : from + 2]!;
          out[to + 1] = source[step === 1 ? from : from + 1]!;
          out[to + 2] = source[from]!;
          out[to + 3] = format === FORMAT_BGRA ? source[from + 3]! : 255;
        }
      }
      return new ImageData(out, width, height);
    } finally {
      this.lib.FPDFBitmap_Destroy(bitmap);
    }
  }
}
