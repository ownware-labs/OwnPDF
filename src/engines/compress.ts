import { STEPS, findStep, isWorthIt, shrinkPixels, shrunkSize, type Squeeze } from '../core/compress.ts';
import { jpegChannels } from '../core/jpeg.ts';
import type { PageFacts, Plan } from '../core/types.ts';
import { encodeJpeg } from './jpeg.ts';
import { readJson, writeChange } from './pageObjects.ts';
import { PdfiumDoc, type PictureSpot } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import type { Qpdf } from './qpdf.ts';
import { OUT, checked, eachWhole } from './sources.ts';

/** One stored picture, and the largest size that it has on any page. */
interface Stored { refs: string[]; dict: Record<string, unknown>; spot: PictureSpot; shown: PageFacts }

const KEPT = ['/Type', '/Subtype', '/SMask', '/Mask', '/Interpolate', '/Intent', '/OC', '/StructParent'];

/** Stencils, pictures with one bit for each pixel, and print colours stay as they are: a JPEG would harm them. */
const canShrink = (dict: Record<string, unknown>): boolean =>
  dict['/ImageMask'] !== true && !Array.isArray(dict['/Mask']) && dict['/BitsPerComponent'] !== 1 && dict['/ColorSpace'] !== '/DeviceCMYK';

/** PDFium knows where a picture is, and qpdf knows its number in the file. The size and the length connect the two. */
function findPictures(doc: PdfiumDoc, objects: Record<string, { stream?: { dict: Record<string, unknown> } }>): Stored[] {
  const byMark = new Map<string, { refs: string[]; dict: Record<string, unknown> }>();
  for (const [key, { stream }] of Object.entries(objects)) {
    if (stream?.dict['/Subtype'] !== '/Image' || !canShrink(stream.dict)) continue;
    const mark = `${stream.dict['/Width']}x${stream.dict['/Height']} ${stream.dict['/Length']}`;
    byMark.set(mark, { refs: [...(byMark.get(mark)?.refs ?? []), key.slice(4)], dict: stream.dict });
  }
  const found = new Map<string, Stored>();
  for (let page = 1; page <= doc.pageCount; page += 1) {
    for (const spot of doc.pictureSpots(page)) {
      const mark = `${spot.width}x${spot.height} ${spot.bytes}`;
      const stored = byMark.get(mark);
      // Two different pictures with the same size and length cannot be told apart. Both stay as they are.
      if (!stored || stored.refs.length > 1) continue;
      const old = found.get(mark);
      const shown = { width: Math.max(old?.shown.width ?? 0, spot.shown.width), height: Math.max(old?.shown.height ?? 0, spot.shown.height) };
      found.set(mark, { ...stored, spot: old?.spot ?? spot, shown });
    }
  }
  return [...found.values()].filter(({ spot }) => jpegChannels(doc.jpegHead(spot)) !== 4);
}

async function squeezed(doc: PdfiumDoc, picture: Stored, { dpi, quality }: Squeeze): Promise<{ bytes: Uint8Array; dict: Record<string, unknown> } | null> {
  const pixels = doc.picturePixels(picture.spot);
  const size = shrunkSize(pixels, picture.shown, dpi);
  const small = size.width === pixels.width && size.height === pixels.height ? pixels : new ImageData(shrinkPixels(pixels.data, pixels.width, pixels.height, size), size.width, size.height);
  const { bytes, grey } = await encodeJpeg(small, quality);
  if (!isWorthIt(picture.spot.bytes, bytes.length)) return null;
  const kept = Object.fromEntries(KEPT.flatMap((name) => (picture.dict[name] === undefined ? [] : [[name, picture.dict[name]]])));
  return { bytes, dict: { ...kept, '/Width': size.width, '/Height': size.height, '/BitsPerComponent': 8, '/ColorSpace': grey ? '/DeviceGray' : '/DeviceRGB', '/Filter': '/DCTDecode' } };
}

const PACK = ['--object-streams=generate', '--recompress-flate', '--compression-level=9'];

async function makeSmaller(qpdf: Qpdf, path: string, goal: Extract<Plan, { kind: 'compress' }>['goal'], report: JobReport): Promise<{ bytes: Uint8Array<ArrayBuffer>; pages: number }> {
  const doc = await PdfiumDoc.open(qpdf.read(path), '');
  try {
    const [{ maxobjectid }, objects] = readJson(qpdf, path, ['--json-key=qpdf']).qpdf;
    const pictures = findPictures(doc, objects);
    const rounds = 'squeeze' in goal ? 1 : Math.ceil(Math.log2(STEPS.length)) + 1;
    let done = 0;
    const pack = async (squeeze: Squeeze | null): Promise<Uint8Array<ArrayBuffer>> => {
      const changes: Record<string, object> = {};
      for (const [i, picture] of (squeeze ? pictures : []).entries()) {
        report.progress((done += 1), pictures.length * rounds + 1);
        const next = await squeezed(doc, picture, squeeze!);
        if (!next) continue;
        qpdf.write(`/picture-${i}`, next.bytes);
        changes[picture.refs[0]!] = { stream: { datafile: `/picture-${i}`, dict: next.dict } };
      }
      const files = Object.values(changes).map((change) => (change as { stream: { datafile: string } }).stream.datafile);
      qpdf.run([path, ...(files.length ? [`--update-from-json=${writeChange(qpdf, maxobjectid, changes)}`] : []), ...PACK, OUT]);
      for (const file of files) qpdf.remove(file);
      return qpdf.read(OUT);
    };
    const pages = doc.pageCount;
    if ('squeeze' in goal) return { bytes: await pack(goal.squeeze), pages };
    const steps = findStep(goal.maxBytes, STEPS.length);
    const sizes = new Map<number, Uint8Array<ArrayBuffer>>();
    let step = steps.next();
    while (!step.done) {
      const bytes = await pack(step.value < 0 ? null : STEPS[step.value]!);
      sizes.clear();
      sizes.set(step.value, bytes);
      step = steps.next(bytes.length);
    }
    return { bytes: sizes.get(step.value) ?? (await pack(STEPS[step.value] ?? null)), pages };
  } finally {
    doc.close();
  }
}

export function compress({ outputs, goal }: Extract<Plan, { kind: 'compress' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  const inner: JobReport = outputs.length > 1 ? { ...report, progress: () => {} } : report;
  return eachWhole(outputs, files, report, async (qpdf, path, output, file) => {
    const { bytes, pages } = await makeSmaller(qpdf, path, goal, inner);
    if ('maxBytes' in goal && Math.min(bytes.length, file.blob.size) > goal.maxBytes) report.note('over-target', file.name);
    const saves = bytes.length < file.blob.size * 0.99;
    if (!saves) report.note('already-small', file.name);
    // The original of a protected file still has its password, so only an open file can stay as it is.
    const best = saves || file.guarded ? bytes : new Uint8Array(await file.blob.arrayBuffer());
    return { ...(await checked(output.name, best, pages)), before: file.blob.size };
  });
}
