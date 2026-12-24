import { describe, expect, it } from 'vitest';
import { cropPage, placingPage, restorePage, seenSize, visibleEdges } from './boxes.ts';
import { boxBetween, boxFor, boxFromMargins, marginsOf, pull, slide, withBox, type CropOptions } from './cropping.ts';
import { mirror, placeAt } from './placing.ts';

const page = (over: Record<string, unknown> = {}) => ({ '/MediaBox': [0, 0, 600, 800], ...over });
const half = { x: 0, y: 0, width: 0.5, height: 0.25 };

describe('the visible part of a page', () => {
  it('is the crop box inside the media box', () => {
    expect(visibleEdges(page({ '/CropBox': [50, -100, 900, 1000] }))).toEqual([50, 0, 600, 800]);
    expect(visibleEdges(page({ '/CropBox': [600, 800, 0, 0] }))).toEqual([0, 0, 600, 800]);
    expect(visibleEdges(page({ '/CropBox': [700, 0, 900, 100] }))).toEqual([0, 0, 600, 800]);
    expect(visibleEdges({})).toEqual([0, 0, 612, 792]);
  });
  it('has the size that a reader shows', () => {
    expect(seenSize(page({ '/Rotate': 90 }))).toEqual({ width: 800, height: 600 });
    expect(seenSize(page({ '/Rotate': -180 }))).toEqual({ width: 600, height: 800 });
  });
});

describe('cropping a page', () => {
  it.each([[0, [0, 600, 300, 800]], [90, [0, 0, 150, 400]], [180, [300, 0, 600, 200]], [270, [450, 400, 600, 800]]])('keeps the upper left part of a page turned by %i', (turn, box) =>
    expect(cropPage(page({ '/Rotate': turn }), half)['/CropBox']).toEqual(box));
  it('keeps the other boxes inside, or takes them away', () => {
    const cropped = cropPage(page({ '/TrimBox': [100, 100, 500, 700], '/ArtBox': [400, 0, 600, 100] }), half);
    expect(cropped['/TrimBox']).toEqual([100, 600, 300, 700]);
    expect(cropped).not.toHaveProperty('/ArtBox');
  });
});

describe('placing a layer', () => {
  it('leaves a plain page alone', () => expect(placingPage(page())).toBeNull());
  it('gives qpdf one box only, and brings the old ones back', () => {
    const original = page({ '/CropBox': [50, -100, 900, 1000], '/TrimBox': [60, 60, 100, 100], '/UserUnit': 2, '/Rotate': 90 });
    const placing = placingPage(original)!;
    expect(placing).toEqual({ '/MediaBox': [50, 0, 600, 800], '/Rotate': 90 });
    expect(restorePage({ ...placing, '/Contents': '5 0 R' }, original)).toEqual({ ...original, '/Contents': '5 0 R' });
  });
});

describe('nine places', () => {
  const size = { width: 100, height: 20 };
  const A = { width: 600, height: 800 };
  it('keeps the margin', () => {
    expect(placeAt('tl', size, 0, A, 30)).toEqual({ x: 30, y: 30, ...size });
    expect(placeAt('br', size, 0, A, 30)).toEqual({ x: 470, y: 750, ...size });
    expect(placeAt('mc', size, 45, A, 30)).toEqual({ x: 250, y: 390, ...size });
  });
  it('keeps the corners of a turned box inside', () => {
    const box = placeAt('tl', size, 90, A, 30);
    expect([box.x + 50, box.y + 10].map(Math.round)).toEqual([40, 80]);
  });
  it('centres what is too large', () => expect(placeAt('br', { width: 900, height: 20 }, 0, A, 30).x).toBe(-150));
  it('mirrors for facing pages', () => expect([mirror('bl'), mirror('tr'), mirror('mc')]).toEqual(['br', 'tl', 'mc']));
});

describe('the crop frame', () => {
  const options: CropOptions = { page: 2, all: false, box: null, own: { 1: half } };
  it('belongs to one page or to all', () => {
    expect(withBox(options, half)).toEqual({ own: { 1: half, 2: half } });
    expect(withBox({ ...options, page: 1 }, null)).toEqual({ own: {} });
    expect(boxFor({ ...options, all: true, box: half }, 9)).toBe(half);
    expect(boxFor(options, 2)).toBeNull();
  });
  it('stays on the page and never closes', () => {
    expect(slide(half, 2, -1)).toMatchObject({ x: 0.5, y: 0 });
    expect(pull(half, 'l', 2, 0).width).toBeCloseTo(0.02);
    expect(pull(half, 'br', 9, 9)).toEqual({ x: 0, y: 0, width: 1, height: 1 });
    expect(boxBetween(0.5, 0.5, 0.505, 0.9)).toBeNull();
    expect(boxBetween(0.9, 2, 0.1, 0.5)).toMatchObject({ x: 0.1, y: 0.5, height: 0.5 });
  });
  it('changes to millimetres and back', () => {
    const A4 = { width: 595.28, height: 841.89 };
    const margins = { left: 10, top: 20, right: 30, bottom: 40 };
    expect(marginsOf(boxFromMargins(margins, A4), A4)).toEqual(margins);
    expect(boxFromMargins({ left: 0, top: 0, right: 0, bottom: 0 }, A4)).toBeNull();
    expect(boxFromMargins({ left: 999, top: 0, right: 999, bottom: 0 }, A4)!.width).toBeCloseTo(0.02);
  });
});
