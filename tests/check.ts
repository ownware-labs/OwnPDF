import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { init, type WrappedPdfiumModule } from '@embedpdf/pdfium';
import { expect } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { qpdf } from './qpdf.ts';

/** Looks at result files with programs that did not make them. */

export interface Facts { text: string[]; sizes: [number, number][]; outline: [string, number][]; title: string }

export async function readPdf(bytes: Uint8Array, password = ''): Promise<Facts> {
  const loading = getDocument({ data: bytes.slice(), verbosity: 0, password });
  const pdf = await loading.promise;
  const facts: Facts = { text: [], sizes: [], outline: [], title: '' };
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    facts.text.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' ').trim());
    const view = page.getViewport({ scale: 1 });
    facts.sizes.push([Math.round(view.width), Math.round(view.height)]);
  }
  for (const entry of (await pdf.getOutline()) ?? []) {
    facts.outline.push([entry.title, (await pdf.getPageIndex((entry.dest as [never])[0])) + 1]);
  }
  const { info } = await pdf.getMetadata();
  facts.title = (info as { Title?: string }).Title ?? '';
  await loading.destroy();
  return facts;
}

/** The first word of each page, such as "SMALL-2". */
export const tags = (facts: Facts): string[] => facts.text.map((text) => text.split(' ')[0]!);

export async function expectSound(bytes: Uint8Array, password = ''): Promise<Facts> {
  const { code, text } = await qpdf({ 'in.pdf': bytes }, [`--password=${password}`, '--check', 'in.pdf']);
  expect(text).toContain('No syntax or stream encoding errors');
  expect(code).toBe(0);
  return readPdf(bytes, password);
}

export interface Annotation { type: string; name: string; value: unknown; contents: string; options: string[]; required: boolean; multiline: boolean; rect: number[] }

/** Comments, links and form fields of each page, as another reader sees them. */
export async function annotations(bytes: Uint8Array): Promise<Annotation[][]> {
  const loading = getDocument({ data: bytes.slice(), verbosity: 0 });
  const pdf = await loading.promise;
  const out: Annotation[][] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const list = (await (await pdf.getPage(number)).getAnnotations()) as Record<string, unknown>[];
    out.push(list.map((entry) => ({
      type: String(entry.fieldType ?? entry.subtype), name: String(entry.fieldName ?? ''), value: entry.fieldValue ?? null, contents: (entry.contentsObj as { str: string } | undefined)?.str ?? '',
      options: ((entry.options ?? []) as { displayValue: string }[]).map((option) => option.displayValue), required: entry.required === true, multiline: entry.multiLine === true, rect: entry.rect as number[],
    })));
  }
  await loading.destroy();
  return out;
}

/** The boxes and the unit of each page, straight from the file. */
export async function pageDictionaries(bytes: Uint8Array): Promise<Record<string, unknown>[]> {
  const { text } = await qpdf({ 'in.pdf': bytes }, ['--json=2', '--json-key=pages', '--json-key=qpdf', 'in.pdf']);
  const json = JSON.parse(text) as { pages: { object: string }[]; qpdf: [object, Record<string, { value: Record<string, unknown> }>] };
  return json.pages.map((page) => json.qpdf[1][`obj:${page.object}`]!.value);
}

/** The whole file with nothing compressed, to search for text that must be gone. */
export async function rawText(bytes: Uint8Array): Promise<string> {
  const { out } = await qpdf({ 'in.pdf': bytes }, ['in.pdf', '--qdf', '--object-streams=disable', 'out.pdf']);
  return Buffer.from(out!).toString('latin1');
}

let library: Promise<WrappedPdfiumModule> | null = null;
const pdfium = () => (library ??= init({ wasmBinary: readFileSync(createRequire(import.meta.url).resolve('@embedpdf/pdfium/pdfium.wasm')).buffer as ArrayBuffer }).then((lib) => {
  lib.PDFiumExt_Init();
  return lib;
}));

/** Colors at points of a page. A point is a share of the width and height, from the upper left corner. */
export async function colorsAt(bytes: Uint8Array, page: number, points: [number, number][], password = ''): Promise<string[]> {
  const lib = await pdfium();
  const heap = () => (lib.pdfium as unknown as { HEAPU8: Uint8Array }).HEAPU8;
  const at = lib.pdfium.wasmExports.malloc(bytes.length);
  heap().set(bytes, at);
  const doc = lib.FPDF_LoadMemDocument(at, bytes.length, password);
  const handle = lib.FPDF_LoadPage(doc, page - 1);
  const [width, height] = [Math.round(lib.FPDF_GetPageWidthF(handle)), Math.round(lib.FPDF_GetPageHeightF(handle))];
  const bitmap = lib.FPDFBitmap_CreateEx(width, height, 4, 0, 0);
  lib.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
  lib.FPDF_RenderPageBitmap(bitmap, handle, 0, 0, width, height, 0, 0x11);
  const pixels = lib.FPDFBitmap_GetBuffer(bitmap);
  const colors = points.map(([x, y]) => {
    const from = pixels + (Math.floor(y * height) * width + Math.floor(x * width)) * 4;
    return nameColor(...([...heap().subarray(from, from + 3)] as [number, number, number]));
  });
  lib.FPDFBitmap_Destroy(bitmap);
  lib.FPDF_ClosePage(handle);
  lib.FPDF_CloseDocument(doc);
  lib.pdfium.wasmExports.free(at);
  return colors;
}

function nameColor(r: number, g: number, b: number): string {
  const [red, green, blue] = [r > 180, g > 180, b > 180];
  if (red && green && blue) return 'white';
  return red ? 'red' : green ? 'green' : blue ? 'blue' : 'dark';
}

export const CORNERS: [number, number][] = [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]];
