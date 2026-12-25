import type { Box, PageFacts } from './geometry.ts';
import type { Area } from './layout/page.ts';
import type { Matrix } from './matrix.ts';

/** Rules for the page boxes inside a PDF. A box is [left, bottom, right, top], before the rotation of the page. */

type Edges = [number, number, number, number];
export interface PageObject { ref: string; value: Record<string, unknown> }

const LETTER: Edges = [0, 0, 612, 792];

function edges(value: unknown): Edges | null {
  if (!Array.isArray(value) || value.length !== 4 || !value.every((part) => typeof part === 'number')) return null;
  const [a, b, c, d] = value as Edges;
  return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
}

function overlap(a: Edges, b: Edges): Edges | null {
  const both: Edges = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  return both[0] < both[2] && both[1] < both[3] ? both : null;
}

/** The part of the page that a reader shows. */
export function visibleEdges(page: Record<string, unknown>): Edges {
  const media = edges(page['/MediaBox']) ?? LETTER;
  const crop = edges(page['/CropBox']);
  return (crop && overlap(media, crop)) ?? media;
}

const turnOf = (page: Record<string, unknown>): number => (((Number(page['/Rotate']) || 0) % 360) + 360) % 360;
/** The size of the page as it is seen, after its rotation. */
export function seenSize(page: Record<string, unknown>): PageFacts {
  const [left, bottom, right, top] = visibleEdges(page);
  return turnOf(page) % 180 ? { width: top - bottom, height: right - left } : { width: right - left, height: top - bottom };
}

const equal = (a: Edges | null, b: Edges): boolean => a !== null && a.every((part, i) => Math.abs(part - b[i]!) < 0.001);

const OTHERS = ['/TrimBox', '/BleedBox', '/ArtBox'];
const PLACING = ['/MediaBox', '/CropBox', '/TrimBox', '/UserUnit'];

/** Finds a part of the page as it is seen, given as shares from its upper left corner, in the space of the PDF. */
function placeOf(page: Record<string, unknown>, x1: number, y1: number, x2: number, y2: number): Edges {
  const [left, bottom, right, top] = visibleEdges(page);
  const [width, height] = [right - left, top - bottom];
  switch (turnOf(page)) {
    case 90: return [left + y1 * width, bottom + x1 * height, left + y2 * width, bottom + x2 * height];
    case 180: return [right - x2 * width, bottom + y1 * height, right - x1 * width, bottom + y2 * height];
    case 270: return [right - y2 * width, top - x2 * height, right - y1 * width, top - x1 * height];
    default: return [left + x1 * width, top - y2 * height, left + x2 * width, top - y1 * height];
  }
}

/** The same for an area in points. In the result, "y" is the lower edge and "bottom" the upper one, because a PDF counts from below. */
export function inPdf(page: Record<string, unknown>, area: Area): Area {
  const { width, height } = seenSize(page);
  const [x, y, right, bottom] = placeOf(page, area.x / width, area.y / height, area.right / width, area.bottom / height);
  return { x, y, right, bottom };
}

/** The way from the space of the PDF to the page as it is seen. There, y grows downwards. */
export function seenMatrix(page: Record<string, unknown>): Matrix {
  const [left, bottom, right, top] = visibleEdges(page);
  switch (turnOf(page)) {
    case 90: return [0, 1, 1, 0, -bottom, -left];
    case 180: return [-1, 0, 0, 1, right, -bottom];
    case 270: return [0, -1, -1, 0, top, right];
    default: return [1, 0, 0, -1, -left, top];
  }
}

/** Keeps one part of a page, given as shares of the page as it is seen. The content outside stays in the file, but no reader shows it. */
export function cropPage(page: Record<string, unknown>, part: Box): Record<string, unknown> {
  const crop = placeOf(page, part.x, part.y, part.x + part.width, part.y + part.height).map((value) => Math.round(value * 1000) / 1000) as Edges;
  const next: Record<string, unknown> = { ...page, '/CropBox': crop };
  for (const name of OTHERS) {
    const old = edges(page[name]);
    const inside = old && overlap(old, crop);
    if (inside) next[name] = inside;
    else delete next[name];
  }
  return next;
}

/**
 * qpdf places an overlay by the trim box and the unit of a page, and the page itself by its media box. This gives the
 * page that qpdf must see, with one box only, so that both cover exactly the visible part. Null when the page is fine as it is.
 */
export function placingPage(page: Record<string, unknown>): Record<string, unknown> | null {
  const seen = visibleEdges(page);
  if (page['/TrimBox'] === undefined && page['/UserUnit'] === undefined && equal(edges(page['/MediaBox']), seen)) return null;
  const next: Record<string, unknown> = { ...page, '/MediaBox': seen };
  for (const name of ['/CropBox', '/TrimBox', '/UserUnit']) delete next[name];
  return next;
}

/** Gives a page its own boxes and unit back. */
export function restorePage(page: Record<string, unknown>, original: Record<string, unknown>): Record<string, unknown> {
  const next = { ...page };
  for (const name of PLACING) {
    if (original[name] === undefined) delete next[name];
    else next[name] = original[name];
  }
  return next;
}
