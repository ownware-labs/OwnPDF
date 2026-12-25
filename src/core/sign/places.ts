import { takeFromParent } from '../archive/clean.ts';
import { isDict, isReference, type Dict, type PdfObjects, type Value } from '../archive/objects.ts';
import { seenMatrix } from '../boxes.ts';
import { boundsOf } from '../content/areas.ts';
import type { ProblemCode } from '../errors.ts';
import type { Area } from '../layout/page.ts';
import { inverse, move, type Matrix } from '../matrix.ts';
import type { SealPlace } from './seal.ts';

/** Finds where a file can be signed, and adds the signature to its form. */

/** An empty field that waits for a signature. "area" is its place on the page as it is seen. Null: nobody can see it. */
export interface SignField { name: string; page: number; area: Area | null }
/** "signed" counts the signatures that are there. "stop" says why no other one can follow. */
export interface SignFacts { fields: SignField[]; signed: number; onlyFields: boolean; stop: ProblemCode | null }

const DEEPEST = 20;
const PRINT_AND_LOCKED = 132;
const SIGNATURES_ONLY_ADD = 3;

interface FormEntry { ref: string; name: string; dict: Dict; kind: string; widgets: string[] }

function formEntries(objects: PdfObjects): FormEntry[] {
  const out: FormEntry[] = [];
  const seen = new Set<string>();
  const read = (value: Value | undefined, above: string, kind: string, depth: number): void => {
    const dict = objects.dict(value);
    if (!dict || !isReference(value) || seen.has(value) || depth > DEEPEST) return;
    seen.add(value);
    const own = objects.name(dict['/T']).slice(2);
    const name = [above, own].filter(Boolean).join('.');
    const type = objects.name(dict['/FT']) || kind;
    const kids = objects.list(dict['/Kids']);
    const fields = kids.filter((kid) => objects.dict(kid)?.['/T'] !== undefined);
    if (fields.length) return fields.forEach((kid) => read(kid, name, type, depth + 1));
    out.push({ ref: value, name, dict, kind: type, widgets: dict['/Subtype'] === '/Widget' ? [value] : kids.filter(isReference) });
  };
  for (const field of objects.list(objects.dict(objects.dict(objects.trailer['/Root'])?.['/AcroForm'])?.['/Fields'])) read(field, '', '', 0);
  return out;
}

/** The rule that a signature sets for everybody after it. 1: no change at all. 2: only answers and signatures in fields that are there. */
function ruleOf(objects: PdfObjects, signature: Dict, lock: Dict | null): number {
  const rules = objects.list(signature['/Reference']).map((entry) => objects.dict(entry)).filter((entry) => objects.name(entry?.['/TransformMethod']) === '/DocMDP')
    // Without a number, the standard means 2.
    .map((entry) => objects.number(objects.dict(entry?.['/TransformParams'])?.['/P']) ?? 2);
  return Math.min(SIGNATURES_ONLY_ADD, ...[...rules, objects.number(lock?.['/P'])].filter((rule) => rule !== null));
}

/** A page with everything that it takes from the list above it. The file does not change. */
function pageOf(objects: PdfObjects, ref: string): Dict {
  const page = { ...objects.dict(ref) };
  takeFromParent(objects, page);
  for (const key of ['/MediaBox', '/CropBox']) if (page[key] !== undefined) page[key] = objects.list(page[key]).map((value) => objects.number(value));
  page['/Rotate'] = objects.number(page['/Rotate']) ?? 0;
  return page;
}

const boxOf = (objects: PdfObjects, value: Value | undefined): [number, number, number, number] => {
  const [a = 0, b = 0, c = 0, d = 0] = objects.list(value).map((part) => objects.number(part) ?? 0);
  return [a, b, c, d];
};

export function signFacts(objects: PdfObjects, pages: string[]): SignFacts {
  const at = new Map(pages.flatMap((ref, i) => objects.list(objects.dict(ref)?.['/Annots']).filter(isReference).map((note) => [note, i + 1] as const)));
  const fields: SignField[] = [];
  let signed = 0;
  let rule = SIGNATURES_ONLY_ADD;
  for (const { name, dict, kind, widgets } of formEntries(objects)) {
    if (kind !== '/Sig') continue;
    const signature = objects.dict(dict['/V']);
    if (signature) {
      signed += 1;
      rule = Math.min(rule, ruleOf(objects, signature, objects.dict(dict['/Lock'])));
      continue;
    }
    const widget = widgets.find((ref) => at.has(ref));
    const page = widget === undefined ? 1 : at.get(widget)!;
    const [a, b, c, d] = boxOf(objects, objects.dict(widget)?.['/Rect']);
    const matrix = seenMatrix(pageOf(objects, pages[page - 1]!));
    const visible = Math.abs(c - a) >= 1 && Math.abs(d - b) >= 1;
    fields.push({ name, page, area: visible ? boundsOf([move(matrix, [a, b]), move(matrix, [c, d])]) : null });
  }
  const onlyFields = rule === 2;
  return { fields, signed, onlyFields, stop: rule <= 1 || (onlyFields && !fields.length) ? 'signed-final' : null };
}

/** "look" is the drawing for the place, as wide and high as the area on the page as it is seen. */
export function addSignature(objects: PdfObjects, pages: string[], place: SealPlace, signature: Dict, look: string | null): string {
  const root = objects.dict(objects.trailer['/Root'])!;
  const pageRef = pages[place.page - 1]!;
  const page = pageOf(objects, pageRef);
  const value = objects.add(signature);
  if (look) {
    // A reader lays the drawing into the frame of the field. On a turned page the drawing must turn as well.
    const [a, b, c, d] = inverse(seenMatrix(page))!;
    objects.dict(look)!['/Matrix'] = [a, b, -c, -d, 0, 0];
  }
  const drawing: Dict = look ? { '/AP': { '/N': look } } : {};
  const entries = formEntries(objects);
  const open = place.field === null ? undefined : entries.find((entry) => entry.name === place.field && entry.kind === '/Sig');
  const form = objects.dict(root['/AcroForm']) ?? (root['/AcroForm'] = { '/Fields': [] } as Dict);
  form['/SigFlags'] = SIGNATURES_ONLY_ADD;
  if (open) {
    open.dict['/V'] = value;
    const widget = open.widgets.map((ref) => objects.dict(ref)).find(isDict);
    if (widget) Object.assign(widget, drawing);
    return value;
  }
  const taken = new Set(entries.map((entry) => entry.name.split('.')[0]));
  let number = 1;
  while (taken.has(`Signature${number}`)) number += 1;
  const area = place.area && inversely(page, place.area);
  const field = objects.add({
    '/Type': '/Annot', '/Subtype': '/Widget', '/FT': '/Sig', '/T': `u:Signature${number}`, '/V': value, '/F': PRINT_AND_LOCKED, '/P': pageRef,
    '/Rect': area ? [area.x, area.y, area.right, area.bottom].map((side) => Math.round(side * 1000) / 1000) : [0, 0, 0, 0], ...drawing,
  });
  addTo(objects, form, '/Fields', field);
  addTo(objects, objects.dict(pageRef)!, '/Annots', field);
  return value;
}

function inversely(page: Dict, area: Area): Area {
  const matrix: Matrix = inverse(seenMatrix(page))!;
  return boundsOf([move(matrix, [area.x, area.y]), move(matrix, [area.right, area.bottom])]);
}

function addTo(objects: PdfObjects, owner: Dict, key: string, entry: string): void {
  const list = objects.get(owner[key]);
  if (Array.isArray(list)) list.push(entry);
  else owner[key] = [entry];
}
