import { PDFDocument } from '@cantoo/pdf-lib';
import { withExtension } from '../core/fileNames.ts';
import { findPaper } from '../core/scan/edges.ts';
import { applyLook, toBits, type ScanLook } from '../core/scan/looks.ts';
import { straighten, type Picture } from '../core/scan/straighten.ts';
import type { Plan } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { addPicturePage, type StoredPicture } from './imagePdf.ts';
import { encode, openImage, type OpenImage } from './images.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import { checked } from './sources.ts';

/** An A4 page at 300 dpi. More pixels make the file larger, but the letters no clearer. */
const LARGEST = 3508;

async function pixelsOf(image: OpenImage, page: number): Promise<Picture> {
  const bitmap = await image.bitmap(page);
  const scale = Math.min(1, LARGEST / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

async function store(pdf: PDFDocument, picture: Picture, look: ScanLook): Promise<StoredPicture> {
  const { width, height, data } = picture;
  if (look === 'black') {
    const ref = pdf.context.register(pdf.context.flateStream(toBits(picture), { Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ColorSpace: 'DeviceGray', BitsPerComponent: 1 }));
    return { ref, width, height };
  }
  return pdf.embedJpg(await (await encode(new ImageData(data, width, height), 'image/jpeg')).arrayBuffer());
}

/** Makes a PDF from photos of paper pages. */
export async function scanPhotos(plan: Extract<Plan, { kind: 'scan' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const total = plan.outputs.reduce((sum, output) => sum + output.pages.length, 0);
  const out: OutputFile[] = [];
  let done = 0;
  for (const output of plan.outputs) {
    const pdf = await PDFDocument.create();
    const whole: number[] = [];
    for (const { fileId, page, turn } of output.pages) {
      report.progress(done, total);
      const photo = await pixelsOf(await openImage(await bytesOf(files.find((file) => file.id === fileId)!.blob)), page);
      const paper = plan.straighten ? findPaper(photo) : null;
      if (plan.straighten && !paper) whole.push(pdf.getPageCount() + 1);
      addPicturePage(pdf, await store(pdf, applyLook(paper ? straighten(photo, paper) : photo, plan.look), plan.look), turn, plan.layout);
      done += 1;
    }
    const name = withExtension(output.name, 'pdf');
    out.push(await checked(name, new Uint8Array(await pdf.save()), output.pages.length));
    if (whole.length) report.note('no-paper', name, { pages: whole });
  }
  return out;
}
