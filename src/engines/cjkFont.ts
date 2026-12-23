import type { WrappedPdfiumModule } from '@embedpdf/pdfium';
// The package does not export its font files, so this is a path and not a package name.
import fontUrl from '../../node_modules/@embedpdf/fonts-sc/fonts/NotoSansHans-Regular.otf?url';
import { Problem } from '../core/errors.ts';

/**
 * PDFium cannot see the fonts of the device. Text that names a Chinese font, but does not contain it, would stay blank.
 * PDFium asks for such a font through a table of functions. It gets one bundled font, which is loaded at the first request.
 */

const EAST_ASIAN = new Set([128, 129, 134, 136]);
const HANDLE = 1;
const NAME = 'NotoSansHans';

let bytes: Uint8Array | null = null;
let loading: Promise<void> | null = null;
let missed = false;

export function installFont(lib: WrappedPdfiumModule): void {
  const { addFunction, setValue, wasmExports } = lib.pdfium;
  const memory = () => (lib.pdfium as unknown as { HEAPU8: Uint8Array }).HEAPU8;
  const table = [
    addFunction(() => {}, 'vi'), // Release
    addFunction(() => {}, 'vii'), // EnumFonts
    addFunction((_self: number, _weight: number, _italic: number, charset: number) => {
      if (!EAST_ASIAN.has(charset)) return 0;
      missed ||= !bytes;
      return bytes ? HANDLE : 0;
    }, 'iiiiiiii'), // MapFont
    addFunction(() => 0, 'iii'), // GetFont
    addFunction((_self: number, _font: number, part: number, buffer: number, size: number) => {
      if (part !== 0 || !bytes) return 0;
      if (buffer && size >= bytes.length) memory().set(bytes, buffer);
      return bytes.length;
    }, 'iiiiii'), // GetFontData
    addFunction((_self: number, _font: number, buffer: number, size: number) => {
      if (buffer && size > NAME.length) memory().set(new TextEncoder().encode(`${NAME}\0`), buffer);
      return NAME.length + 1;
    }, 'iiiii'), // GetFaceName
    addFunction(() => 134, 'iii'), // GetFontCharset
    addFunction(() => {}, 'vii'), // DeleteFont
  ];
  const info = wasmExports.malloc((table.length + 1) * 4);
  setValue(info, 1, 'i32');
  table.forEach((entry, i) => setValue(info + (i + 1) * 4, entry, 'i32'));
  lib.FPDF_SetSystemFontInfo(info);
}

/** Says if PDFium asked for the font before it was here, and forgets the answer. */
export function fontWasMissed(): boolean {
  const answer = missed;
  missed = false;
  return answer;
}

export const loadFont = (): Promise<void> => (loading ??= fetch(fontUrl).then(async (response) => {
  if (!response.ok) throw new Error(`font ${response.status}`);
  bytes = new Uint8Array(await response.arrayBuffer());
}).catch((error: unknown) => {
  loading = null;
  throw new Problem('job-failed', String(error));
}));
