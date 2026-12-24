import type { WrappedPdfiumModule } from '@embedpdf/pdfium';
import { leaning, type Letter, type Link, type PageText, type PlacedPicture, type Rule, type Style } from '../core/layout/page.ts';

/** Reads the letters, thin lines, links and pictures of one page with PDFium. */

const TEXT = 1, PATH = 2, IMAGE = 3, FORM = 5;
const INVISIBLE = 3;
const MOVE = 2, LINE = 0;
const LINK = 2;
const ITALIC = 64;
/** A drawing can have a million lines. A table has a few hundred. */
const MAX_RULES = 20_000;
const MAX_DEPTH = 8;
/** A filled shape that is thinner than this is a line. */
const THIN = 3;
const SCALE = 64;

type Matrix = [number, number, number, number, number, number];
type Point = [number, number];

const times = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix =>
  [a * g + b * i, a * h + b * j, c * g + d * i, c * h + d * j, e * g + f * i + k, e * h + f * j + l];
const move = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];
const hex = (value: number): string => Math.max(0, Math.min(255, value)).toString(16).padStart(2, '0');

/** The length of a turned letter along its line, from the level box around it. */
function lengthAlong(width: number, height: number, angle: number, size: number): number {
  const [cos, sin] = [Math.abs(Math.cos((angle * Math.PI) / 180)), Math.abs(Math.sin((angle * Math.PI) / 180))];
  return Math.max(0, cos > sin ? (width - size * sin) / cos : (height - size * cos) / sin);
}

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
        if (leaning((Math.round((Math.atan2(-matrix[1], matrix[0]) * 180) / Math.PI) + 360) % 360) === 0) this.lib.FPDFTextObj_SetTextRenderMode(object, INVISIBLE);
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
      const [xs, ys] = this.corners(matrix, [[0, 0], [1, 0], [0, 1], [1, 1]]);
      // The order is the same as in PdfiumDoc.pictureSpots, which counts only pictures with a known size.
      if (this.lib.FPDFImageObj_GetImagePixelSize(object, this.at, this.at + 4)) this.pictures.push({ x: Math.min(...xs), y: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys), spot: this.pictures.length });
    } else if (depth < MAX_DEPTH) {
      const count = this.lib.FPDFFormObj_CountObjects(object);
      for (let i = 0; i < count; i += 1) this.object(this.lib.FPDFFormObj_GetObject(object, i), matrix, depth + 1);
    }
  }

  private corners(matrix: Matrix, points: Point[]): [number[], number[]] {
    const moved = points.map((point) => move(matrix, point));
    return [moved.map(([x]) => x), moved.map(([, y]) => y)];
  }

  private path(object: number, matrix: Matrix): void {
    if (this.rules.length >= MAX_RULES || !this.lib.FPDFPath_GetDrawMode(object, this.at, this.at + 4)) return;
    const [filled, stroked] = [this.num(0, 'i32') !== 0, this.num(4, 'i32') !== 0];
    const count = this.lib.FPDFPath_CountSegments(object);
    if ((!filled && !stroked) || count > 400) return;
    const points: { point: Point; type: number; close: boolean }[] = [];
    for (let i = 0; i < count; i += 1) {
      const segment = this.lib.FPDFPath_GetPathSegment(object, i);
      if (!this.lib.FPDFPathSegment_GetPoint(segment, this.at, this.at + 4)) return;
      points.push({ point: move(matrix, [this.num(0, 'float'), this.num(4, 'float')]), type: this.lib.FPDFPathSegment_GetType(segment), close: this.lib.FPDFPathSegment_GetClose(segment) });
    }
    if (stroked) this.strokes(points);
    else this.bars(points);
  }

  private strokes(points: { point: Point; type: number; close: boolean }[]): void {
    let start: Point = [0, 0], last: Point = [0, 0];
    for (const { point, type, close } of points) {
      if (type === MOVE) start = point;
      else if (type === LINE) this.rule(last, point);
      if (close) this.rule(point, start);
      last = point;
    }
  }

  /** Some programs draw a line as a very thin filled box. One path can hold many of them. */
  private bars(points: { point: Point; type: number }[]): void {
    const starts = points.flatMap(({ type }, i) => (type === MOVE ? [i] : []));
    for (const [i, from] of starts.entries()) {
      const part = points.slice(from, starts[i + 1]);
      if (part.length < 4 || part.length > 5 || part.some(({ type }) => type !== MOVE && type !== LINE)) continue;
      const [xs, ys] = [part.map(({ point }) => point[0]), part.map(({ point }) => point[1])];
      const [x, right, y, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      if (bottom - y <= THIN && right - x > THIN) this.rule([x, (y + bottom) / 2], [right, (y + bottom) / 2]);
      else if (right - x <= THIN && bottom - y > THIN) this.rule([(x + right) / 2, y], [(x + right) / 2, bottom]);
    }
  }

  private rule([x1, y1]: Point, [x2, y2]: Point): void {
    const [across, down] = [Math.abs(x2 - x1), Math.abs(y2 - y1)];
    if (Math.min(across, down) > 0.7 || Math.max(across, down) < 4) return;
    this.rules.push({ x: Math.min(x1, x2), right: Math.max(x1, x2), y: Math.min(y1, y2), bottom: Math.max(y1, y2) });
  }

  private letters(): Letter[] {
    const { lib } = this;
    const text = lib.FPDFText_LoadPage(this.page);
    if (!text) return [];
    const out: (Letter & { originX: number })[] = [];
    let place = -2;
    // One text object has one style, so the slow questions are asked once for each.
    let known = -1;
    let style: Style = { size: 10, font: '', bold: false, italic: false, color: '#000000', hidden: false };
    let angle = 0;
    try {
      const count = lib.FPDFText_CountChars(text);
      for (let i = 0; i < count; i += 1) {
        const code = lib.FPDFText_GetUnicode(text, i);
        // PDFium adds spaces and line ends of its own. The layout finds them from the places.
        if (lib.FPDFText_IsGenerated(text, i) === 1 || code === 0 || code === 0xfffe || code === 0xffff) continue;
        const object = lib.FPDFText_GetTextObject(text, i);
        if (object !== known || !object) {
          known = object;
          [style, angle] = this.styleOf(text, i, object);
        }
        if (!lib.FPDFText_GetCharOrigin(text, i, this.at, this.at + 8)) continue;
        const [x, base] = move(this.view, [this.num(0, 'double'), this.num(8, 'double')]);
        if (!lib.FPDFText_GetLooseCharBox(text, i, this.at)) continue;
        const [left, top, right, bottom] = [0, 4, 8, 12].map((step) => this.num(step, 'float')) as [number, number, number, number];
        const [xs, ys] = this.corners(this.view, [[left, top], [right, bottom]]);
        const end = leaning(angle) === 0 ? Math.max(...xs) : x + lengthAlong(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), angle, style.size);
        // PDFium writes 2 for a hyphen at the end of a line.
        const sign = code === 2 ? '-' : String.fromCodePoint(code);
        const last = out.at(-1);
        // One sign can stand for several letters, such as "ffi". They all have the same place.
        if (last && place === i - 1 && last.style === style && last.originX === x && last.base === base && sign.trim()) {
          last.text += sign;
          last.right = Math.max(last.right, end);
        } else out.push({ text: sign, x: angle === 0 ? Math.min(...xs) : x, right: end, base, angle, style, originX: x });
        place = i;
      }
    } finally {
      lib.FPDFText_ClosePage(text);
    }
    return out.map(({ originX: _, ...letter }) => letter);
  }

  private styleOf(text: number, i: number, object: number): [Style, number] {
    const { lib } = this;
    const raw = lib.FPDFText_GetFontSize(text, i);
    const matrix = lib.FPDFText_GetMatrix(text, i, this.at) ? times([0, 4, 8, 12, 16, 20].map((step) => this.num(step, 'float')) as Matrix, this.view) : null;
    const size = Math.round((matrix ? Math.hypot(matrix[2], matrix[3]) * raw : raw) * 10) / 10 || 10;
    const angle = matrix ? Math.round((Math.atan2(-matrix[1], matrix[0]) * 180) / Math.PI + 360) % 360 : 0;
    const length = Math.min(200, lib.FPDFText_GetFontInfo(text, i, this.at + 64, 200, this.at));
    const flags = length ? this.num(0, 'i32') : 0;
    const name = length ? lib.pdfium.UTF8ToString(this.at + 64, length - 1).replace(/^[A-Z]{6}\+/, '') : '';
    const weight = lib.FPDFText_GetFontWeight(text, i);
    const color = lib.FPDFText_GetFillColor(text, i, this.at, this.at + 4, this.at + 8, this.at + 12) ? `#${hex(this.num(0, 'i32'))}${hex(this.num(4, 'i32'))}${hex(this.num(8, 'i32'))}` : '#000000';
    return [{ size, font: name, color, bold: weight >= 600 || /bold|black|heavy|demi/i.test(name), italic: (flags & ITALIC) !== 0 || /italic|oblique/i.test(name), hidden: object !== 0 && lib.FPDFTextObj_GetTextRenderMode(object) === INVISIBLE }, angle];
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
        const [left, top, right, bottom] = [0, 4, 8, 12].map((step) => this.num(step, 'float')) as [number, number, number, number];
        const [xs, ys] = this.corners(this.view, [[left, top], [right, bottom]]);
        if (/^(https?|mailto|tel):/i.test(url)) out.push({ url, x: Math.min(...xs), right: Math.max(...xs), y: Math.min(...ys), bottom: Math.max(...ys) });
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
