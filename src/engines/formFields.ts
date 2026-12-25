import type { WrappedPdfiumModule } from '@embedpdf/pdfium';
import type { FormField, FormKind } from '../core/forms.ts';
import type { PageFacts } from '../core/types.ts';

/** Reads the form of an open PDF with PDFium. */

const WIDGET = 20;
const FORM_KINDS: Record<number, FormKind> = { 2: 'check', 3: 'radio', 4: 'choice', 5: 'list', 6: 'text' };
const FLAG = { readOnly: 1, required: 2, multiline: 1 << 12, secret: 1 << 13, edit: 1 << 18, many: 1 << 21 };

/** What PdfiumDoc lends for the reading. */
export interface FormSource {
  lib: WrappedPdfiumModule;
  form: number;
  pageCount: number;
  withPage: (page: number, work: (handle: number) => void) => void;
  readBuffer: (fill: (at: number, length: number) => number) => Uint8Array;
}

/** Every place in the form where a user can answer. */
export function readFields(source: FormSource): FormField[] {
  const { lib, pageCount, withPage } = source;
  const out: FormField[] = [];
  for (let page = 1; page <= pageCount; page += 1) {
    withPage(page, (handle) => {
      const size = { width: lib.FPDF_GetPageWidthF(handle), height: lib.FPDF_GetPageHeightF(handle) };
      const count = lib.FPDFPage_GetAnnotCount(handle);
      for (let i = 0; i < count; i += 1) {
        const annotation = lib.FPDFPage_GetAnnot(handle, i);
        const field = annotation && lib.FPDFAnnot_GetSubtype(annotation) === WIDGET ? readField(source, annotation, handle, page, size) : null;
        if (field) out.push({ ...field, key: `${page}:${i}` });
        lib.FPDFPage_CloseAnnot(annotation);
      }
    });
  }
  // All buttons of a radio question share one answer: the number of the button that is on.
  const chosen = new Map(out.flatMap((field) => (field.type === 'radio' && field.answer !== -1 ? [[field.name, field.answer] as const] : [])));
  return out.map((field) => (field.type === 'radio' ? { ...field, answer: chosen.get(field.name) ?? -1 } : field));
}

function readField({ lib, form, readBuffer }: FormSource, annotation: number, handle: number, page: number, size: PageFacts): Omit<FormField, 'key'> | null {
  const type = FORM_KINDS[lib.FPDFAnnot_GetFormFieldType(form, annotation)];
  if (!type) return null;
  const read = (fill: (at: number, length: number) => number) => new TextDecoder('utf-16le').decode(readBuffer(fill)).replace(/\0+$/, '');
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
    open: type === 'choice' ? Boolean(flags & FLAG.edit) : type === 'list' && Boolean(flags & FLAG.many), ...seenBox(lib, annotation, handle, size),
  };
}

/** The place of an annotation on the page as it is seen, from the upper left corner. */
function seenBox(lib: WrappedPdfiumModule, annotation: number, handle: number, { width, height }: PageFacts): { x: number; y: number; width: number; height: number } {
  const FINE = 64;
  const at = lib.pdfium.wasmExports.malloc(24);
  lib.FPDFAnnot_GetRect(annotation, at);
  const [left, top, right, bottom] = [0, 4, 8, 12].map((step) => lib.pdfium.getValue(at + step, 'float')) as [number, number, number, number];
  const seen = ([[left, top], [right, bottom]] as const).map(([x, y]) => {
    lib.FPDF_PageToDevice(handle, 0, 0, Math.round(width * FINE), Math.round(height * FINE), 0, x, y, at + 16, at + 20);
    return [lib.pdfium.getValue(at + 16, 'i32') / FINE, lib.pdfium.getValue(at + 20, 'i32') / FINE] as const;
  });
  lib.pdfium.wasmExports.free(at);
  const [[x1, y1], [x2, y2]] = seen as [[number, number], [number, number]];
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
}
