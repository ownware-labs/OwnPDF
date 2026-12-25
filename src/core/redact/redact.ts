import type { Dict, PdfObjects, Value } from '../archive/objects.ts';
import { inPdf, seenMatrix, visibleEdges } from '../boxes.ts';
import { hiddenLayers } from '../content/layers.ts';
import { Pruner, contentOf, dropNotes } from '../content/prune.ts';
import { Rewriter, type Glyph, type Rewritten, type Rules } from '../content/rewriter.ts';
import type { StandardFonts } from '../content/textFont.ts';
import { boundsOf, touches } from '../content/areas.ts';
import type { Area } from '../layout/page.ts';
import { quadOf, type Quad } from '../matrix.ts';
import { cleanPage, cleanRoot, namedPlaces } from './clean.ts';

/** Changes the objects of a PDF so that nothing is left in the marked areas, and nothing that no page shows. */

export interface RedactNeeds {
  /** Areas on the page as it is seen, for each page number. */
  areas: ReadonlyMap<number, Area[]>;
  /** Pages that are a picture already. Their areas are part of the picture. */
  drawn: ReadonlySet<number>;
  keepBookmarks: boolean;
  standard: StandardFonts;
}
/** A picture that needs a copy with holes. The holes are places in the picture, from 0 to 1, from its lower left corner. */
export interface PictureJob { page: number; from: string; to: string; holes: Quad[] }
export interface Redacted {
  /** Pages with something in an area that cannot be taken out alone. */
  faults: number[];
  /** Where the page can look different, as it is seen: letters that were larger than the area, and pixels around it. */
  gone: Map<number, Area[]>;
  pictures: PictureJob[];
}

/** The number of the text mode in which nothing is painted. */
const UNPAINTED = 3;

/** Takes everything out of the holes. Text that nobody can see goes away too, but not below a picture: there it is the text of a scan. */
function emptied(objects: PdfObjects, rules: Rules, content: Uint8Array, resources: Dict): Rewritten {
  const unseen: Glyph[] = [];
  const first = new Rewriter(objects, { ...rules, letter: (glyph) => { if (glyph.mode === UNPAINTED) unseen.push(glyph); return false; } }).page(content, resources);
  const scans = first.shown.map(boundsOf);
  const isLoose = ({ quad }: Glyph) => !scans.some((scan) => touches(quad, scan));
  return unseen.some(isLoose) ? new Rewriter(objects, { ...rules, letter: (glyph) => glyph.mode === UNPAINTED && isLoose(glyph) }).page(content, resources) : first;
}

export function redact(objects: PdfObjects, pages: Value[], { areas, drawn, keepBookmarks, standard }: RedactNeeds): Redacted {
  const root = objects.dict(objects.trailer['/Root'])!;
  const [isOff, place, pruner] = [hiddenLayers(objects, root), namedPlaces(objects, root), new Pruner(objects)];
  const out: Redacted = { faults: [], gone: new Map(), pictures: [] };
  pages.forEach((ref, i) => {
    const [page, number] = [objects.dict(ref)!, i + 1];
    const [x, y, right, bottom] = visibleEdges(page);
    const visible: Area = { x, y, right, bottom };
    const holes = drawn.has(number) ? [] : (areas.get(number) ?? []).map((area) => inPdf(page, area));
    const view = seenMatrix(page);
    const seen = ({ x: left, y: low, right: end, bottom: high }: Area): Area => boundsOf(quadOf(view, left, low, end, high));
    cleanPage(objects, page, visible, (areas.get(number) ?? []).map((area) => inPdf(page, area)), place);
    const { content, resources, changed, fault, removed, pictures } = emptied(objects, { holes, visible, isOff, standard }, contentOf(objects, page), objects.dict(page['/Resources']) ?? {});
    if (fault) out.faults.push(number);
    out.gone.set(number, [...removed.map(({ quad }) => boundsOf(quad)), ...pictures.flatMap(({ around }) => around)].map(seen));
    out.pictures.push(...pictures.map(({ from, to, holes }) => ({ page: number, from, to, holes })));
    page['/Resources'] = pruner.needed(content, resources);
    if (changed) page['/Contents'] = objects.add({}, content);
  });
  cleanRoot(objects, root, keepBookmarks, place);
  dropNotes(objects);
  return out;
}
