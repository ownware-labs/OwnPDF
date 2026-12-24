import { init, type WrappedPdfiumModule } from '@embedpdf/pdfium';
import wasmUrl from '@embedpdf/pdfium/pdfium.wasm?url';
import { canPrint, guardOf } from '../core/access.ts';
import { Problem } from '../core/errors.ts';
import type { FormField, FormKind } from '../core/forms.ts';
import type { PageText } from '../core/layout/page.ts';
import type { FileFacts, PageFacts } from '../core/types.ts';
import { fontWasMissed, installFont, loadFont } from './cjkFont.ts';
import { hidePageText, readPageText } from './pageText.ts';

const ERROR_PASSWORD = 4;
const RENDER_ANNOTATIONS = 0x01;
const RENDER_RGBA = 0x10;
const FORMAT_BGRA = 4;
const OBJECT_IMAGE = 3;
const OBJECT_FORM = 5;
const MAX_SIDE = 16_384;
const MAX_PIXELS = 200_000_000;

export interface Picture { width: number; height: number; jpeg: Uint8Array<ArrayBuffer> | null; pixels: () => ImageData }

/** Where a picture is on a page. "path" leads to it through groups. "bytes" is its stored length. */
export interface PictureSpot { page: number; path: number[]; width: number; height: number; bytes: number; shown: PageFacts; matrix: Matrix }
type Matrix = [number, number, number, number];

const WIDGET = 20;
const FORM_KINDS: Record<number, FormKind> = { 2: 'check', 3: 'radio', 4: 'choice', 5: 'list', 6: 'text' };
const FLAG = { readOnly: 1, required: 2, multiline: 1 << 12, secret: 1 << 13, edit: 1 << 18, many: 1 << 21 };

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
/** The PDFium numbers of a sticky note, a link, the window of a comment, and a form field. */
const KEEPS_ITS_LOOK = new Set([1, 2, 16, 20]);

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

  /** Draws comments that leave their look to the reader, such as a highlight. Returns true when there was one. A sticky note stays as it is, because its words are not on the page. */
  drawComments(): boolean {
    let drawn = false;
    for (let page = 1; page <= this.pageCount; page += 1) {
      this.withPage(page, (handle) => {
        for (let i = this.lib.FPDFPage_GetAnnotCount(handle) - 1; i >= 0; i -= 1) {
          const comment = this.lib.FPDFPage_GetAnnot(handle, i);
          if (!comment) continue;
          if (!KEEPS_ITS_LOOK.has(this.lib.FPDFAnnot_GetSubtype(comment)) && !this.lib.FPDFAnnot_HasKey(comment, 'AP')) drawn = this.lib.EPDFAnnot_GenerateAppearance(comment) || drawn;
          this.lib.FPDFPage_CloseAnnot(comment);
        }
      });
    }
    return drawn;
  }

  facts(): FileFacts {
    const protection = {
      encrypted: this.lib.EPDF_IsEncrypted(this.doc), ownerUnlocked: this.lib.EPDF_IsOwnerUnlocked(this.doc),
      permissions: this.lib.FPDF_GetDocPermissions(this.doc),
    };
    return { kind: 'pdf', format: 'pdf', pages: this.pageSizes(), guard: guardOf(protection), printable: canPrint(protection) };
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

  /** Draws a page on white. The scale is in pixels for one PDF point. "without" leaves out the level text, or the notes and comments. */
  async render(page: number, scale: number, without?: 'text' | 'comments'): Promise<ImageData> {
    for (;;) {
      if (!this.doc) throw new Problem('job-failed', 'closed');
      const image = this.draw(page, scale, without);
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

  private draw(page: number, scale: number, without?: 'text' | 'comments'): ImageData {
    return this.withPage(page, (handle) => {
      if (without === 'text') hidePageText(this.lib, this.doc, handle);
      const width = Math.max(1, Math.round(this.lib.FPDF_GetPageWidthF(handle) * scale));
      const height = Math.max(1, Math.round(this.lib.FPDF_GetPageHeightF(handle) * scale));
      if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) throw new Problem('page-too-big', `page ${page}`);
      const bitmap = this.lib.FPDFBitmap_CreateEx(width, height, FORMAT_BGRA, 0, 0);
      if (!bitmap) throw new Problem('out-of-memory');
      try {
        this.lib.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
        this.lib.FPDF_RenderPageBitmap(bitmap, handle, 0, 0, width, height, 0, (without === 'comments' ? 0 : RENDER_ANNOTATIONS) | RENDER_RGBA);
        // The call above leaves out form fields and their values.
        if (without !== 'comments') this.lib.FPDF_FFLDraw(this.form, bitmap, handle, 0, 0, width, height, 0, RENDER_ANNOTATIONS | RENDER_RGBA);
        const at = this.lib.FPDFBitmap_GetBuffer(bitmap);
        return new ImageData(new Uint8ClampedArray(heap(this.lib).slice(at, at + width * height * 4).buffer), width, height);
      } finally {
        this.lib.FORM_OnBeforeClosePage(handle, this.form);
        this.lib.FPDFBitmap_Destroy(bitmap);
      }
    });
  }

  /** The letters, lines, links and pictures of a page, with their places. */
  text(page: number): PageText { return this.withPage(page, (handle) => readPageText(this.lib, this.doc, handle)); }

  /** True when no page has anything on it. */
  isBlank(): boolean {
    return Array.from({ length: this.pageCount }, (_, i) => i + 1).every((page) => this.withPage(page, (handle) => this.lib.FPDFPage_CountObjects(handle) === 0));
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

  /** Every picture on a page, with its size on paper. */
  pictureSpots(page: number): PictureSpot[] {
    const { malloc, free } = this.lib.pdfium.wasmExports;
    const buffer = malloc(24);
    const out: PictureSpot[] = [];
    const visit = (object: number, path: number[], [a, b, c, d]: Matrix): void => {
      const type = this.lib.FPDFPageObj_GetType(object);
      if (type !== OBJECT_IMAGE && type !== OBJECT_FORM) return;
      if (!this.lib.FPDFPageObj_GetMatrix(object, buffer)) return;
      const [e, f, g, h] = [0, 4, 8, 12].map((at) => this.lib.pdfium.getValue(buffer + at, 'float')) as Matrix;
      const matrix: Matrix = [e * a + f * c, e * b + f * d, g * a + h * c, g * b + h * d];
      if (type === OBJECT_FORM) {
        const count = path.length < 8 ? this.lib.FPDFFormObj_CountObjects(object) : 0;
        for (let i = 0; i < count; i += 1) visit(this.lib.FPDFFormObj_GetObject(object, i), [...path, i], matrix);
      } else if (this.lib.FPDFImageObj_GetImagePixelSize(object, buffer, buffer + 4)) {
        const [width, height] = [this.lib.pdfium.getValue(buffer, 'i32'), this.lib.pdfium.getValue(buffer + 4, 'i32')];
        out.push({ page, path, width, height, bytes: this.lib.FPDFImageObj_GetImageDataRaw(object, 0, 0), shown: { width: Math.hypot(matrix[0], matrix[1]), height: Math.hypot(matrix[2], matrix[3]) }, matrix });
      }
    };
    try {
      this.withPage(page, (handle) => {
        const count = this.lib.FPDFPage_CountObjects(handle);
        for (let i = 0; i < count; i += 1) visit(this.lib.FPDFPage_GetObject(handle, i), [i], [1, 0, 0, 1]);
      });
    } finally {
      free(buffer);
    }
    return out;
  }

  private withPicture<T>({ page, path }: PictureSpot, work: (object: number, page: number) => T): T {
    return this.withPage(page, (handle) => work(path.slice(1).reduce((object, i) => this.lib.FPDFFormObj_GetObject(object, i), this.lib.FPDFPage_GetObject(handle, path[0]!)), handle));
  }
  /** The picture as the reader shows it: turned, and with its holes and soft edges. "upright" is true when that is how it is stored. */
  seenPicture(spot: PictureSpot, scale: number): { image: ImageData; upright: boolean } | null {
    return this.withPicture(spot, (object, page) => {
      let [a, b, c, d] = spot.matrix;
      const turns = this.lib.FPDFPage_GetRotation(page);
      for (let i = 0; i < turns; i += 1) [a, b, c, d] = [b, -a, d, -c];
      const at = this.lib.pdfium.wasmExports.malloc(24);
      [a, b, c, d, 0, 0].forEach((value, i) => this.lib.pdfium.setValue(at + i * 4, value * scale, 'float'));
      const bitmap = this.lib.FPDFPageObj_SetMatrix(object, at) ? this.lib.FPDFImageObj_GetRenderedBitmap(this.doc, page, object) : 0;
      this.lib.pdfium.wasmExports.free(at);
      return bitmap ? { image: this.pixelsOf(bitmap), upright: a > 0 && d > 0 && Math.abs(b) + Math.abs(c) < 0.01 * (a + d) } : null;
    });
  }
  picturePixels(spot: PictureSpot): ImageData { return this.withPicture(spot, (object) => this.imagePixels(object)); }
  /** The stored JPEG, or nothing for another format. */
  jpegHead(spot: PictureSpot): Uint8Array { return this.withPicture(spot, (object) => this.rawJpeg(object)) ?? new Uint8Array(); }

  /** Every place in the form where a user can answer. */
  fields(): FormField[] {
    const out: FormField[] = [];
    for (let page = 1; page <= this.pageCount; page += 1) {
      this.withPage(page, (handle) => {
        const size = { width: this.lib.FPDF_GetPageWidthF(handle), height: this.lib.FPDF_GetPageHeightF(handle) };
        const count = this.lib.FPDFPage_GetAnnotCount(handle);
        for (let i = 0; i < count; i += 1) {
          const annotation = this.lib.FPDFPage_GetAnnot(handle, i);
          const field = annotation && this.lib.FPDFAnnot_GetSubtype(annotation) === WIDGET ? this.readField(annotation, handle, page, size) : null;
          if (field) out.push({ ...field, key: `${page}:${i}` });
          this.lib.FPDFPage_CloseAnnot(annotation);
        }
      });
    }
    // All buttons of a radio question share one answer: the number of the button that is on.
    const chosen = new Map(out.flatMap((field) => (field.type === 'radio' && field.answer !== -1 ? [[field.name, field.answer] as const] : [])));
    return out.map((field) => (field.type === 'radio' ? { ...field, answer: chosen.get(field.name) ?? -1 } : field));
  }

  private readField(annotation: number, handle: number, page: number, size: PageFacts): Omit<FormField, 'key'> | null {
    const { lib, form } = this;
    const type = FORM_KINDS[lib.FPDFAnnot_GetFormFieldType(form, annotation)];
    if (!type) return null;
    const read = (fill: (at: number, length: number) => number) => new TextDecoder('utf-16le').decode(this.readBuffer(fill)).replace(/\0+$/, '');
    const flags = lib.FPDFAnnot_GetFormFieldFlags(form, annotation);
    const name = read((at, length) => lib.FPDFAnnot_GetFormFieldName(form, annotation, at, length));
    const value = read((at, length) => lib.FPDFAnnot_GetFormFieldValue(form, annotation, at, length)).replaceAll(/\r\n?/g, '\n');
    const index = lib.FPDFAnnot_GetFormControlIndex(form, annotation);
    const on = lib.FPDFAnnot_IsChecked(form, annotation);
    const options = Array.from({ length: Math.max(0, lib.FPDFAnnot_GetOptionCount(form, annotation)) }, (_, i) => read((at, length) => lib.FPDFAnnot_GetOptionLabel(form, annotation, i, at, length)));
    const answers = { text: value, choice: value, check: on, radio: on ? index : -1, list: options.filter((_, i) => lib.FPDFAnnot_IsOptionSelected(form, annotation, i)) };
    return {
      name, type, page, options, index, answer: answers[type], label: read((at, length) => lib.FPDFAnnot_GetFormFieldAlternateName(form, annotation, at, length)) || name,
      multiline: type === 'text' && Boolean(flags & FLAG.multiline), secret: type === 'text' && Boolean(flags & FLAG.secret), readOnly: Boolean(flags & FLAG.readOnly), required: Boolean(flags & FLAG.required),
      open: type === 'choice' ? Boolean(flags & FLAG.edit) : type === 'list' && Boolean(flags & FLAG.many), ...this.seenBox(annotation, handle, size),
    };
  }

  /** The place of an annotation on the page as it is seen, from the upper left corner. */
  private seenBox(annotation: number, handle: number, { width, height }: PageFacts): { x: number; y: number; width: number; height: number } {
    const FINE = 64;
    const at = this.lib.pdfium.wasmExports.malloc(24);
    this.lib.FPDFAnnot_GetRect(annotation, at);
    const [left, top, right, bottom] = [0, 4, 8, 12].map((step) => this.lib.pdfium.getValue(at + step, 'float')) as Matrix;
    const seen = ([[left, top], [right, bottom]] as const).map(([x, y]) => {
      this.lib.FPDF_PageToDevice(handle, 0, 0, Math.round(width * FINE), Math.round(height * FINE), 0, x, y, at + 16, at + 20);
      return [this.lib.pdfium.getValue(at + 16, 'i32') / FINE, this.lib.pdfium.getValue(at + 20, 'i32') / FINE] as const;
    });
    this.lib.pdfium.wasmExports.free(at);
    const [[x1, y1], [x2, y2]] = seen as [[number, number], [number, number]];
    return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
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
    return this.pixelsOf(bitmap);
  }

  private pixelsOf(bitmap: number): ImageData {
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
