import { PDFDocument, degrees, drawImage, type PDFRef } from '@cantoo/pdf-lib';
import { jpegOrientation } from '../core/exif.ts';
import { PLAIN_LAYOUT, placeImage } from '../core/imageLayout.ts';
import type { ImageLayout, Turn } from '../core/types.ts';
import { encode, openImage, type OpenImage } from './images.ts';

/** A picture that is already in the PDF. The size is in pixels. */
export interface StoredPicture { ref: PDFRef; width: number; height: number }

/** A JPEG goes into the PDF unchanged. Only a mirrored photo, or another format, is written again. */
async function embed(pdf: PDFDocument, image: OpenImage, page: number): Promise<{ picture: StoredPicture; turn: Turn }> {
  if (image.jpeg) {
    const turn = ({ 1: 0, 3: 180, 6: 90, 8: 270 } as Record<number, Turn>)[jpegOrientation(image.jpeg)];
    if (turn !== undefined) {
      try {
        return { picture: await pdf.embedJpg(image.jpeg), turn };
      } catch {
        // An unusual JPEG: let the browser decode it below.
      }
    }
  }
  const bitmap = await image.bitmap(page);
  const type = image.jpeg ? 'image/jpeg' : 'image/png';
  const bytes = await (await encode(bitmap, type)).arrayBuffer();
  bitmap.close();
  return { picture: image.jpeg ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes), turn: 0 };
}

/** Adds one picture as a page. The extra turn is the one that the user chose. */
export async function addImagePage(pdf: PDFDocument, image: OpenImage, page: number, turn: Turn, layout: ImageLayout): Promise<void> {
  const { picture, turn: stored } = await embed(pdf, image, page);
  addPicturePage(pdf, picture, ((stored + turn) % 360) as Turn, layout);
}

/** Adds a page with one picture, turned clockwise. */
export function addPicturePage(pdf: PDFDocument, picture: StoredPicture, total: Turn, layout: ImageLayout): void {
  const sideways = total % 180 !== 0;
  const seen = sideways ? { width: picture.height, height: picture.width } : { width: picture.width, height: picture.height };
  const place = placeImage(seen, layout);
  const [width, height] = sideways ? [place.height, place.width] : [place.width, place.height];
  // pdf-lib turns counter-clockwise around the lower left corner, so each turn needs its own start corner.
  const corner = { 0: [0, 0], 90: [0, place.height], 180: [place.width, place.height], 270: [place.width, 0] }[total] as [number, number];
  const sheet = pdf.addPage([place.page.width, place.page.height]);
  const name = sheet.node.newXObject('Picture', picture.ref);
  sheet.pushOperators(...drawImage(name, { x: place.x + corner[0], y: place.y + corner[1], width, height, rotate: degrees(-total), xSkew: degrees(0), ySkew: degrees(0) }));
}

export async function imageToPdf(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const image = await openImage(bytes);
  const pdf = await PDFDocument.create();
  for (let page = 1; page <= image.pageCount; page += 1) await addImagePage(pdf, image, page, 0, PLAIN_LAYOUT);
  return (await pdf.save()) as Uint8Array<ArrayBuffer>;
}
