import type { Dict, PdfObjects } from '../core/archive/objects.ts';
import type { Quad } from '../core/matrix.ts';
import { colorOf } from '../core/redact/look.ts';
import { keptOf, packPixels, paintHoles, pictureKind, type PictureKind } from '../core/redact/picture.ts';
import type { PictureJob } from '../core/redact/redact.ts';
import { encodeJpeg } from './jpeg.ts';
import { readJson, writeChange } from './pageObjects.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { Qpdf } from './qpdf.ts';

/** Makes copies of pictures with painted holes. */

const QUALITY = 92;
const [CLEAR, WHITE] = [[0, 0, 0], [255, 255, 255]] as const;
/** Darker than this means that the stencil paints here. */
const MIDDLE = 128;

/** A small PDF that shows each stored picture alone on a page, one point for each pixel. So PDFium can unpack every kind of picture. */
function showCase(qpdf: Qpdf, path: string, refs: string[], sizes: Map<string, { width: number; height: number }>): Uint8Array {
  const [{ maxobjectid }, found] = readJson(qpdf, path, ['--json-key=qpdf', '--json-object=trailer']).qpdf;
  const root = (found.trailer!.value as Dict)['/Root'] as string;
  const [tree, first] = [`${maxobjectid + 1} 0 R`, maxobjectid + 2];
  const changes: Record<string, object> = { [root]: { value: { '/Type': '/Catalog', '/Pages': tree } } };
  refs.forEach((ref, i) => {
    const { width, height } = sizes.get(ref)!;
    const [page, content] = [`${first + i * 2} 0 R`, `${first + i * 2 + 1} 0 R`];
    changes[page] = { value: { '/Type': '/Page', '/Parent': tree, '/MediaBox': [0, 0, width, height], '/Resources': { '/XObject': { '/P': ref } }, '/Contents': content } };
    changes[content] = { stream: { dict: {}, data: btoa(`${width} 0 0 ${height} 0 0 cm /P Do`) } };
  });
  changes[tree] = { value: { '/Type': '/Pages', '/Count': refs.length, '/Kids': refs.map((_, i) => `${first + i * 2} 0 R`) } };
  qpdf.run([path, `--update-from-json=${writeChange(qpdf, first + refs.length * 2, changes)}`, '--object-streams=generate', '/shown.pdf']);
  const bytes = qpdf.read('/shown.pdf');
  qpdf.remove('/shown.pdf');
  return bytes;
}

/** A stencil has no color of its own. Drawn in black on white, its marks are dark. */
async function stencilPixels(doc: PdfiumDoc, page: number): Promise<ImageData> {
  const image = await doc.render(page, 1);
  for (let i = 0; i < image.data.length; i += 4) image.data.fill(image.data[i]! < MIDDLE ? 0 : 255, i, i + 3);
  return image;
}

const sizeOf = (objects: PdfObjects, ref: string) => {
  const dict = objects.dict(ref);
  return { width: objects.number(dict?.['/Width']) ?? 0, height: objects.number(dict?.['/Height']) ?? 0 };
};

/** Fills in the new pictures. Returns the pages with a picture that cannot be changed. */
export async function paintPictures(qpdf: Qpdf, path: string, objects: PdfObjects, jobs: PictureJob[], color: string): Promise<number[]> {
  const kinds = new Map<string, PictureKind | null>();
  const sizes = new Map<string, { width: number; height: number }>();
  for (const { from } of jobs) {
    const kind = pictureKind(objects, objects.dict(from)!);
    kinds.set(from, kind);
    for (const ref of [from, kind?.mask?.ref]) if (ref) sizes.set(ref, sizeOf(objects, ref));
  }
  const bad = new Set(jobs.filter(({ from }) => !kinds.get(from) || [from, kinds.get(from)!.mask?.ref].some((ref) => ref && !(sizes.get(ref)!.width * sizes.get(ref)!.height))).map(({ page }) => page));
  const ready = jobs.filter(({ page }) => !bad.has(page));
  const refs = [...new Set(ready.flatMap(({ from }) => [from, ...(kinds.get(from)!.mask ? [kinds.get(from)!.mask!.ref] : [])]))];
  if (!refs.length) return [...bad];
  const doc = await PdfiumDoc.open(showCase(qpdf, path, refs, sizes), '');
  const painted = async (ref: string, holes: Quad[], stencil: boolean, paint: readonly [number, number, number]): Promise<ImageData> => {
    const page = refs.indexOf(ref) + 1;
    const spot = stencil ? null : doc.pictureSpots(page)[0];
    const image = spot ? doc.picturePixels(spot) : await stencilPixels(doc, page);
    paintHoles(image, holes, paint);
    return image;
  };
  const stored = (image: ImageData): [Dict, Uint8Array] => {
    const { data, bits, space } = packPixels(image);
    return [{ '/Type': '/XObject', '/Subtype': '/Image', '/Width': image.width, '/Height': image.height, '/BitsPerComponent': bits, '/ColorSpace': space }, data];
  };
  const asStencil = (image: ImageData): [Dict, Uint8Array] => {
    const [dict, data] = stored(image);
    delete dict['/ColorSpace'];
    return [{ ...dict, '/ImageMask': true }, data];
  };
  try {
    for (const { from, to, holes } of ready) {
      const { stencil, photo, mask } = kinds.get(from)!;
      const old = objects.dict(from)!;
      if (stencil) {
        const [dict, data] = asStencil(await painted(from, holes, true, WHITE));
        objects.fill(to, { ...keptOf(old), ...dict }, data);
        continue;
      }
      const image = await painted(from, holes, false, colorOf(color));
      const [dict, data] = stored(image);
      const next: Dict = { ...keptOf(old), ...dict };
      if (mask) next[mask.key] = objects.add(...(mask.key === '/SMask' ? stored(await painted(mask.ref, holes, false, CLEAR)) : asStencil(await painted(mask.ref, holes, true, WHITE))));
      if (!photo || dict['/BitsPerComponent'] === 1) objects.fill(to, next, data);
      else {
        const { bytes, grey } = await encodeJpeg(image, QUALITY);
        objects.fill(to, { ...next, '/ColorSpace': grey ? '/DeviceGray' : '/DeviceRGB', '/Filter': '/DCTDecode' }, bytes);
      }
    }
  } finally {
    doc.close();
  }
  return [...bad];
}
