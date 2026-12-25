import type { Dict, PdfObjects, Value } from '../archive/objects.ts';
import { inPdf, seenSize, visibleEdges } from '../boxes.ts';
import { hiddenLayers } from '../content/layers.ts';
import { Pruner, contentOf, dropNotes } from '../content/prune.ts';
import { Rewriter, type Glyph, type Rewritten, type Rules } from '../content/rewriter.ts';
import type { StandardFonts } from '../content/textFont.ts';
import { boundsOf, touches } from '../content/areas.ts';
import type { Area } from '../layout/page.ts';
import type { Quad } from '../matrix.ts';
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

/** The other way round: from the space of the PDF to the page as it is seen. */
function toSeen(page: Dict): (area: Area) => Area {
  const { width, height } = seenSize(page);
  const [origin, far] = [inPdf(page, { x: 0, y: 0, right: 0, bottom: 0 }), inPdf(page, { x: width, y: height, right: width, bottom: height })];
  const across = inPdf(page, { x: width, y: 0, right: width, bottom: 0 });
  const isTurned = Math.abs(across.x - origin.x) < 1e-6;
  const [signX, signY] = [Math.sign(far.x - origin.x), Math.sign(far.y - origin.y)];
  return ({ x, y, right, bottom }) => boundsOf(([[x, y], [right, bottom]] as const).map(([px, py]) => {
    const [dx, dy] = [(px - origin.x) * signX, (py - origin.y) * signY];
    return isTurned ? [dy, dx] : [dx, dy];
  }));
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
    const seen = toSeen(page);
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
