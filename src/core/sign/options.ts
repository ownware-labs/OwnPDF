import { Problem } from '../errors.ts';
import type { Box, PageFacts } from '../geometry.ts';
import { moveBox, type Signature } from '../marks.ts';
import { pdfName, type PlanInput } from '../tool.ts';
import type { Plan } from '../types.ts';
import type { Certificate } from './certificate.ts';
import type { SignFacts, SignField } from './places.ts';
import type { SealLook, SealWords } from './seal.ts';

/** What the user chooses before a file is signed with a certificate. */

export interface SealOptions {
  /** Null: nobody has chosen a page yet. */
  page: number | null;
  certificate: Certificate | null;
  /** What the file says about signatures. Null: nobody has looked yet. */
  facts: SignFacts | null;
  /** The signature has a place that people see. */
  shown: boolean;
  /** A new place, or the name of a field that waits for a signature. */
  place: { page: number; box: Box } | null;
  field: string | null;
  signature: Signature | null;
  date: boolean; reason: string; location: string;
}

export const newSealOptions = (): SealOptions => ({ page: null, certificate: null, facts: null, shown: true, place: null, field: null, signature: null, date: true, reason: '', location: '' });

const USUAL: PageFacts = { width: 220, height: 70 };
const LEAST: PageFacts = { width: 40, height: 16 };
const EDGE = 36;

/** The usual place is at the lower right, where most people sign. */
export function usualBox(page: PageFacts): Box {
  const [width, height] = [Math.min(USUAL.width, page.width * 0.8), Math.min(USUAL.height, page.height * 0.3)];
  return moveBox({ x: page.width - width - EDGE, y: page.height - height - 2 * EDGE, width, height }, 0, 0, page);
}

const between = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), Math.max(low, high));
/** The box for a drag from one point to another. A click puts a box of the usual size there. */
export function drawnBox(from: readonly [number, number], to: readonly [number, number], page: PageFacts): Box {
  // The pointer can leave the page.
  const [[x1, y1], [x2, y2]] = [from, to].map(([x, y]) => [between(x, 0, page.width), between(y, 0, page.height)] as const) as [readonly [number, number], readonly [number, number]];
  const [width, height] = [Math.abs(x2 - x1), Math.abs(y2 - y1)];
  if (width < 6 && height < 6) {
    const usual = usualBox(page);
    return moveBox({ ...usual, x: x1 - usual.width / 2, y: y1 - usual.height / 2 }, 0, 0, page);
  }
  return moveBox({ x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.max(width, LEAST.width), height: Math.max(height, LEAST.height) }, 0, 0, page);
}

export const resizedBox = (box: Box, dx: number, dy: number, page: PageFacts): Box =>
  ({ ...box, width: between(box.width + dx, LEAST.width, page.width - box.x), height: between(box.height + dy, LEAST.height, page.height - box.y) });

/** Most people sign on the last page. */
export const pageToSign = ({ page }: SealOptions, pages: number): number => page ?? pages;

/** The first look at a file: a field that waits for a signature is most likely the right place. */
export function withFacts(facts: SignFacts, old: SealOptions): Partial<SealOptions> {
  // The editor also looks again when somebody comes back from the result. Then the choices stay.
  const first = old.facts || old.place ? undefined : facts.fields[0];
  return first ? { facts, field: first.name, page: first.page } : { facts };
}

export const chosenField = ({ facts, field }: SealOptions): SignField | null => facts?.fields.find(({ name }) => name === field) ?? null;

/** The place of the signature that the page shows now. */
export function shownBox(options: SealOptions): { page: number; box: Box } | null {
  const field = chosenField(options);
  if (field) return field.area && { page: field.page, box: { x: field.area.x, y: field.area.y, width: field.area.right - field.area.x, height: field.area.bottom - field.area.y } };
  return options.shown ? options.place : null;
}

export const lookOf = ({ signature, certificate, date, reason, location }: SealOptions, words: SealWords): SealLook => ({ signature, name: certificate?.name ?? '', date, reason, place: location, words });

export function planSeal(input: PlanInput<SealOptions>, words: SealWords): Plan {
  const { options } = input;
  const { certificate, facts, field, shown, place, reason, location } = options;
  if (facts?.stop) throw new Problem(facts.stop);
  if (!certificate) throw new Problem('certificate-missing');
  if (!certificate.current) throw new Problem('certificate-expired');
  if (!facts) throw new Problem('reading-fields');
  const at = shownBox(options);
  if (!field && ((shown && !place) || facts.onlyFields)) throw new Problem('signature-place');
  return {
    kind: 'certify', archive: '', certificate: certificate.id, reason: reason.trim(), location: location.trim(), look: at && lookOf(options, words),
    outputs: [{ fileId: input.docs[0]!.id, name: pdfName(input), place: { field, page: at?.page ?? chosenField(options)?.page ?? 1, area: at && { x: at.box.x, y: at.box.y, right: at.box.x + at.box.width, bottom: at.box.y + at.box.height } } }],
  };
}
