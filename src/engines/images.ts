import * as UTIF from 'utif2';
import { Problem } from '../core/errors.ts';
import { sniffFormat, type FileFormat } from '../core/fileKinds.ts';
import { PLAIN_LAYOUT, placeImage } from '../core/imageLayout.ts';
import type { FileFacts } from '../core/types.ts';

const MAX_SIDE = 16_384;

/** Reads the picture files that a browser can decode, plus TIFF. */
export interface OpenImage { pageCount: number; bitmap: (page: number) => Promise<ImageBitmap>; jpeg: Uint8Array | null }

export async function openImage(bytes: Uint8Array<ArrayBuffer>): Promise<OpenImage> {
  const format = sniffFormat(bytes);
  if (format === 'tiff') return openTiff(bytes);
  if (!format || format === 'pdf') throw new Problem('unsupported');
  const blob = new Blob([bytes], { type: `image/${format === 'jpg' ? 'jpeg' : format}` });
  const bitmap = () => createImageBitmap(blob).catch(() => { throw new Problem('damaged'); });
  return { pageCount: 1, bitmap, jpeg: format === 'jpg' ? bytes : null };
}

function openTiff(bytes: Uint8Array<ArrayBuffer>): OpenImage {
  let pages: UTIF.IFD[];
  try {
    pages = UTIF.decode(bytes.buffer).filter((page) => page.t256 && page.t257);
  } catch {
    throw new Problem('damaged');
  }
  if (!pages.length) throw new Problem('damaged');
  const bitmap = async (page: number) => {
    const ifd = pages[page - 1]!;
    try {
      UTIF.decodeImage(bytes.buffer, ifd);
      const rgba = UTIF.toRGBA8(ifd);
      return await createImageBitmap(new ImageData(new Uint8ClampedArray(rgba.buffer as ArrayBuffer, rgba.byteOffset, rgba.byteLength), ifd.width, ifd.height));
    } catch {
      throw new Problem('damaged', `page ${page}`);
    }
  };
  return { pageCount: pages.length, bitmap, jpeg: null };
}

export async function imageFacts(image: OpenImage, format: FileFormat): Promise<FileFacts> {
  const pages = [];
  for (let page = 1; page <= image.pageCount; page += 1) {
    const bitmap = await image.bitmap(page);
    pages.push(placeImage({ width: bitmap.width, height: bitmap.height }, PLAIN_LAYOUT).page);
    bitmap.close();
  }
  return { kind: 'image', format, pages, guard: 'none', printable: true };
}

export async function encode(source: ImageBitmap | ImageData, type: 'image/jpeg' | 'image/png'): Promise<Blob> {
  if (source.width > MAX_SIDE || source.height > MAX_SIDE) throw new Problem('page-too-big');
  const canvas = new OffscreenCanvas(source.width, source.height);
  // The picture goes to a file at once, so it stays out of the memory of the graphics chip.
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  if (source instanceof ImageData) context.putImageData(source, 0, 0);
  else context.drawImage(source, 0, 0);
  return canvas.convertToBlob({ type, quality: 0.92 });
}
