import type { WrappedPdfiumModule } from '@embedpdf/pdfium';
import { boundsOf } from '../core/content/areas.ts';
import { linesIn, type PathPoint } from '../core/layout/drawnLines.ts';
import { leadsOut, leaning, type Area, type Letter, type Link, type PageText, type PlacedPicture, type Rule, type Style } from '../core/layout/page.ts';
import { angleOf, hasNoMeaning, lettersOf, styleOf, type RawSign } from '../core/layout/signs.ts';
import { move, quadOf, times, type Matrix, type Point } from '../core/matrix.ts';

/** Reads the letters, thin lines, links and pictures of one page with PDFium. */

const TEXT = 1, PATH = 2, IMAGE = 3, FORM = 5;
const INVISIBLE = 3;
const KINDS: Record<number, PathPoint['kind']> = { 0: 'line', 1: 'curve', 2: 'move' };
const LINK = 2;
const ITALIC = 64;
/** A drawing can have a million lines. A table has a few hundred. */
const MAX_RULES = 20_000;
const MAX_POINTS = 400;
const MAX_DEPTH = 8;
const SCALE = 64;

class PageReader {
  private readonly lib: WrappedPdfiumModule;
  private readonly doc: number;
  private readonly page: number;
  private readonly at: number;
  /** From the space of the PDF to the page as it is seen. */
  private readonly view: Matrix;
  private readonly rules: Rule[] = [];
  private readonly pictures: PlacedPicture[] = [];

  constructor(lib: WrappedPdfiumModule, doc: number, page: number, buffer: number) {
    this.lib = lib;
    this.doc = doc;
    this.page = page;
    this.at = buffer;
    const far = 4096;
    const [[ox, oy], [ax, ay], [bx, by]] = [this.seen(0, 0), this.seen(far, 0), this.seen(0, far)];
    this.view = [(ax - ox) / far, (ay - oy) / far, (bx - ox) / far, (by - oy) / far, ox, oy];
  }

  private num(step: number, type: 'float' | 'double' | 'i32'): number { return this.lib.pdfium.getValue(this.at + step, type); }

  private seen(x: number, y: number): Point {
    const [width, height] = [this.lib.FPDF_GetPageWidthF(this.page), this.lib.FPDF_GetPageHeightF(this.page)];
    this.lib.FPDF_PageToDevice(this.page, 0, 0, Math.round(width * SCALE), Math.round(height * SCALE), 0, x, y, this.at, this.at + 4);
    return [this.num(0, 'i32') / SCALE, this.num(4, 'i32') / SCALE];
  }

  read(): PageText {
    const count = this.lib.FPDFPage_CountObjects(this.page);
    for (let i = 0; i < count; i += 1) this.object(this.lib.FPDFPage_GetObject(this.page, i), this.view, 0);
    return {
      width: this.lib.FPDF_GetPageWidthF(this.page), height: this.lib.FPDF_GetPageHeightF(this.page),
      letters: this.letters(), rules: this.rules, links: this.links(), pictures: this.pictures,
    };
  }

  /** Makes all level text invisible, as long as the page stays open. */
  hideText(): void {
    const hide = (object: number, outer: Matrix, depth: number): void => {
      const type = this.lib.FPDFPageObj_GetType(object);
      const own = type === TEXT || type === FORM ? this.matrixOf(object) : null;
      if (!own) return;
      const matrix = times(own, outer);
      if (type === TEXT) {
        if (leaning(angleOf(matrix)) === 0) this.lib.FPDFTextObj_SetTextRenderMode(object, INVISIBLE);
      } else if (depth < MAX_DEPTH) {
        const count = this.lib.FPDFFormObj_CountObjects(object);
        for (let i = 0; i < count; i += 1) hide(this.lib.FPDFFormObj_GetObject(object, i), matrix, depth + 1);
      }
    };
    const count = this.lib.FPDFPage_CountObjects(this.page);
    for (let i = 0; i < count; i += 1) hide(this.lib.FPDFPage_GetObject(this.page, i), this.view, 0);
  }

  private matrixOf(object: number): Matrix | null {
    return this.lib.FPDFPageObj_GetMatrix(object, this.at) ? ([0, 4, 8, 12, 16, 20].map((step) => this.num(step, 'float')) as Matrix) : null;
  }

  private object(object: number, outer: Matrix, depth: number): void {
    const type = this.lib.FPDFPageObj_GetType(object);
    if (type !== PATH && type !== IMAGE && type !== FORM) return;
    const own = this.matrixOf(object);
    if (!own) return;
    const matrix = times(own, outer);
    if (type === PATH) this.path(object, matrix);
    else if (type === IMAGE) {
      // The order is the same as in PdfiumDoc.pictureSpots, which counts only pictures with a known size.
      if (this.lib.FPDFImageObj_GetImagePixelSize(object, this.at, this.at + 4)) this.pictures.push({ ...boundsOf(quadOf(matrix, 0, 0, 1, 1)), spot: this.pictures.length });
    } else if (depth < MAX_DEPTH) {
      const count = this.lib.FPDFFormObj_CountObjects(object);
      for (let i = 0; i < count; i += 1) this.object(this.lib.FPDFFormObj_GetObject(object, i), matrix, depth + 1);
    }
  }

  /** The four numbers of a box in the space of the PDF, as a place on the page. */
  private box(): Area {
    const [left, top, right, bottom] = [0, 4, 8, 12].map((step) => this.num(step, 'float')) as [number, number, number, number];
    return boundsOf([move(this.view, [left, top]), move(this.view, [right, bottom])]);
  }

  private path(object: number, matrix: Matrix): void {
    if (this.rules.length >= MAX_RULES || !this.lib.FPDFPath_GetDrawMode(object, this.at, this.at + 4)) return;
    const [filled, stroked] = [this.num(0, 'i32') !== 0, this.num(4, 'i32') !== 0];
    const count = this.lib.FPDFPath_CountSegments(object);
    if ((!filled && !stroked) || count > MAX_POINTS) return;
    const points: PathPoint[] = [];
    for (let i = 0; i < count; i += 1) {
      const segment = this.lib.FPDFPath_GetPathSegment(object, i);
      if (!this.lib.FPDFPathSegment_GetPoint(segment, this.at, this.at + 4)) return;
      points.push({ point: move(matrix, [this.num(0, 'float'), this.num(4, 'float')]), kind: KINDS[this.lib.FPDFPathSegment_GetType(segment)] ?? 'curve', close: this.lib.FPDFPathSegment_GetClose(segment) });
    }
    this.rules.push(...linesIn(points, stroked));
  }

  private letters(): Letter[] {
    const { lib } = this;
    const text = lib.FPDFText_LoadPage(this.page);
    if (!text) return [];
    const signs: RawSign[] = [];
    // One text object has one style, so the slow questions are asked once for each.
    let known = -1;
    let style: Style = { size: 10, font: '', bold: false, italic: false, color: '#000000', hidden: false };
    let angle = 0;
    try {
      const count = lib.FPDFText_CountChars(text);
      for (let i = 0; i < count; i += 1) {
        const code = lib.FPDFText_GetUnicode(text, i);
        // PDFium adds spaces and line ends of its own. The layout finds them from the places.
        if (lib.FPDFText_IsGenerated(text, i) === 1 || hasNoMeaning(code)) continue;
        const object = lib.FPDFText_GetTextObject(text, i);
        if (object !== known || !object) {
          known = object;
          [style, angle] = this.readStyle(text, i, object);
        }
        if (!lib.FPDFText_GetCharOrigin(text, i, this.at, this.at + 8)) continue;
        const at = move(this.view, [this.num(0, 'double'), this.num(8, 'double')]);
        if (!lib.FPDFText_GetLooseCharBox(text, i, this.at)) continue;
        signs.push({ index: i, code, at, box: this.box(), angle, style });
      }
    } finally {
      lib.FPDFText_ClosePage(text);
    }
    return lettersOf(signs);
  }

  private readStyle(text: number, i: number, object: number): [Style, number] {
    const { lib } = this;
    const matrix = lib.FPDFText_GetMatrix(text, i, this.at) ? times([0, 4, 8, 12, 16, 20].map((step) => this.num(step, 'float')) as Matrix, this.view) : null;
    const length = Math.min(200, lib.FPDFText_GetFontInfo(text, i, this.at + 64, 200, this.at));
    const slanted = length > 0 && (this.num(0, 'i32') & ITALIC) !== 0;
    const font = length ? lib.pdfium.UTF8ToString(this.at + 64, length - 1) : '';
    const color = lib.FPDFText_GetFillColor(text, i, this.at, this.at + 4, this.at + 8, this.at + 12) ? ([0, 4, 8].map((step) => this.num(step, 'i32')) as [number, number, number]) : null;
    const hidden = object !== 0 && lib.FPDFTextObj_GetTextRenderMode(object) === INVISIBLE;
    return [styleOf({ matrix, size: lib.FPDFText_GetFontSize(text, i), font, weight: lib.FPDFText_GetFontWeight(text, i), slanted, color, hidden }), matrix ? angleOf(matrix) : 0];
  }

  private links(): Link[] {
    const { lib } = this;
    const out: Link[] = [];
    const count = lib.FPDFPage_GetAnnotCount(this.page);
    for (let i = 0; i < count; i += 1) {
      const comment = lib.FPDFPage_GetAnnot(this.page, i);
      const link = comment && lib.FPDFAnnot_GetSubtype(comment) === LINK ? lib.FPDFAnnot_GetLink(comment) : 0;
      const length = link ? lib.FPDFAction_GetURIPath(this.doc, lib.FPDFLink_GetAction(link), this.at + 64, 2000) : 0;
      if (length > 1 && length <= 2000 && lib.FPDFAnnot_GetRect(comment, this.at)) {
        const url = lib.pdfium.UTF8ToString(this.at + 64, length - 1);
        if (leadsOut(url)) out.push({ url, ...this.box() });
      }
      if (comment) lib.FPDFPage_CloseAnnot(comment);
    }
    return out;
  }
}

function withReader<T>(lib: WrappedPdfiumModule, doc: number, page: number, work: (reader: PageReader) => T): T {
  const buffer = lib.pdfium.wasmExports.malloc(2100);
  try {
    return work(new PageReader(lib, doc, page, buffer));
  } finally {
    lib.pdfium.wasmExports.free(buffer);
  }
}

export const readPageText = (lib: WrappedPdfiumModule, doc: number, page: number): PageText => withReader(lib, doc, page, (reader) => reader.read());
export const hidePageText = (lib: WrappedPdfiumModule, doc: number, page: number): void => withReader(lib, doc, page, (reader) => reader.hideText());
