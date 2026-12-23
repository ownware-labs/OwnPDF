import { PDFDocument, clip, endPath, popGraphicsState, pushGraphicsState, rectangle, scale } from '@cantoo/pdf-lib';
import { A4 } from '../core/imageLayout.ts';

/** Scales every page to A4, in its own direction, and centres it. Content outside the old page stays hidden. */
export async function fitA4(bytes: Uint8Array): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  for (const page of pdf.getPages()) {
    const box = page.getCropBox();
    const [width, height] = box.width > box.height ? [A4.height, A4.width] : [A4.width, A4.height];
    const factor = Math.min(width / box.width, height / box.height);
    page.node.normalize();
    const start = [pushGraphicsState(), scale(factor, factor), rectangle(box.x, box.y, box.width, box.height), clip(), endPath()];
    page.node.wrapContentStreams(
      pdf.context.register(pdf.context.contentStream(start)), pdf.context.register(pdf.context.contentStream([popGraphicsState()])));
    page.scaleAnnotations(factor, factor);
    const x = (box.x + box.width / 2) * factor - width / 2;
    const y = (box.y + box.height / 2) * factor - height / 2;
    page.setMediaBox(x, y, width, height);
    page.setCropBox(x, y, width, height);
    page.setBleedBox(x, y, width, height);
    page.setTrimBox(x, y, width, height);
    page.setArtBox(x, y, width, height);
  }
  return pdf.save({ updateFieldAppearances: false });
}
