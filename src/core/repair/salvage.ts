import { endAtLine, mend, objectBytes, scanObjects, type Flate, type PdfObject, type Scan } from './objects.ts';
import { bytesOfText, readDict, references, writeDict, type Dict } from './syntax.ts';

/** Builds a PDF from the parts of a damaged one. */

export interface Salvage {
  bytes: Uint8Array<ArrayBuffer>;
  pages: number;
  /** Pages that the file names, but that are not there. */
  lost: number;
  /** Numbers of the new pages with a part that is missing or broken. */
  weak: number[];
}

/** A page takes these from the groups above it when it does not have its own. */
const INHERITED = ['/Resources', '/MediaBox', '/CropBox', '/Rotate'];
const typeOf = (object: PdfObject | undefined): string | undefined => object?.dict?.get('/Type');

/** The pages in their order, and the number of pages that the file should have. */
function pageOrder({ objects, trailer }: Scan): { pages: PdfObject[]; expected: number } {
  const pages: PdfObject[] = [];
  const seen = new Set<number>();
  let lost = 0;
  const visit = (id: number): void => {
    if (seen.has(id)) return;
    seen.add(id);
    const object = objects.get(id);
    if (object?.dict?.has('/Kids')) for (const kid of references(object.dict.get('/Kids'))) visit(kid);
    else if (typeOf(object) === '/Page') pages.push(object!);
    else lost += 1;
  };
  const root = objects.get(references(trailer.get('/Root'))[0] ?? 0) ?? [...objects.values()].findLast((object) => typeOf(object) === '/Catalog');
  const top = references(root?.dict?.get('/Pages'))[0];
  if (top !== undefined) visit(top);
  if (top !== undefined && !lost) return { pages, expected: pages.length };
  // A part of the page list is missing, so every page counts, in the order of the file.
  const others = [...objects.values()].filter((object) => typeOf(object) === '/Page' && !seen.has(object.id));
  // A file that is made for the web tells the number of its pages at the start.
  const web = [...objects.values()].find((object) => object.dict?.has('/Linearized'));
  return { pages: [...pages, ...others], expected: Math.max(pages.length + Math.max(lost, others.length), Number(web?.dict?.get('/N')) || 0, Number(objects.get(top ?? 0)?.dict?.get('/Count')) || 0) };
}

/** The parts with the text and the pictures of a page that are still there. */
const contentsOf = (page: PdfObject, objects: Scan['objects']): number[] => references(page.dict!.get('/Contents')).flatMap((id) => {
  const object = objects.get(id);
  return object?.data ? [id] : object && !object.dict ? references(object.text).filter((inner) => objects.get(inner)?.data) : [];
});

function ownEntries(page: PdfObject, objects: Scan['objects']): Dict {
  const dict: Dict = new Map(page.dict!);
  if (dict.has('/Contents')) dict.set('/Contents', `[${contentsOf(page, objects).map((id) => `${id} ${objects.get(id)!.generation} R`).join(' ')}]`);
  const seen = new Set([page.id]);
  let above = objects.get(references(page.dict!.get('/Parent'))[0] ?? 0);
  while (above?.dict && !seen.has(above.id)) {
    seen.add(above.id);
    for (const name of INHERITED) if (!dict.has(name) && above.dict.has(name)) dict.set(name, above.dict.get(name)!);
    above = objects.get(references(above.dict.get('/Parent'))[0] ?? 0);
  }
  if (!dict.has('/MediaBox')) dict.set('/MediaBox', '[0 0 595 842]');
  if (!dict.has('/Resources')) dict.set('/Resources', '<<>>');
  return dict;
}

/** True when a part of the text, a font or a picture of the page is missing or broken. */
function isWeak(page: PdfObject, dict: Dict, objects: Scan['objects']): boolean {
  const bad = (id: number): boolean => !objects.has(id) || objects.get(id)!.broken;
  if (references(page.dict!.get('/Contents')).some(bad)) return true;
  const inside = (value: string | undefined): Dict | null => {
    const text = value?.startsWith('<<') ? value : objects.get(references(value)[0] ?? 0)?.text;
    return text ? readDict(bytesOfText(text)) : null;
  };
  const resources = inside(dict.get('/Resources'));
  if (!resources) return true;
  return ['/Font', '/XObject'].some((group) => [...(inside(resources.get(group)) ?? new Map<string, string>()).values()].some((value) => references(value).slice(0, 1).some(bad)));
}

/** Null when no page is left, or when the parts are encrypted: without the lost index they cannot be read. */
export function salvage(bytes: Uint8Array, flate: Flate): Salvage | null {
  const scan = scanObjects(bytes, flate);
  if (scan.trailer.has('/Encrypt') || [...scan.objects.values()].some(({ dict }) => dict?.get('/Filter') === '/Standard' && dict.has('/O') && dict.has('/U'))) return null;
  const objects = new Map([...scan.objects].map(([id, object]) => [id, mend(object, flate)]));
  const { pages: found, expected } = pageOrder({ ...scan, objects });
  // A page that lost all its contents would only be an empty sheet.
  const pages = found.filter((page) => !page.dict!.has('/Contents') || contentsOf(page, objects).length > 0 || objects.get(references(page.dict!.get('/Contents'))[0] ?? 0)?.text === '[]' || page.dict!.get('/Contents') === '[]');
  if (!pages.length) return null;

  for (const id of pages.flatMap((page) => contentsOf(page, objects))) objects.set(id, endAtLine(objects.get(id)!, flate));
  const last = [...objects.keys()].reduce((most, id) => Math.max(most, id), 0);
  const [top, root] = [last + 1, last + 2];
  const oldRoot = objects.get(references(scan.trailer.get('/Root'))[0] ?? 0)?.dict ?? [...objects.values()].findLast((object) => typeOf(object) === '/Catalog')?.dict;
  const dicts = new Map(pages.map((page) => [page.id, ownEntries(page, objects)]));
  const weak = pages.flatMap((page, i) => (isWeak(page, dicts.get(page.id)!, objects) ? [i + 1] : []));
  for (const dict of dicts.values()) dict.set('/Parent', `${top} 0 R`);
  const catalog: Dict = new Map(oldRoot ?? [['/Type', '/Catalog']]);
  catalog.set('/Pages', `${top} 0 R`);

  const chunks: Uint8Array[] = [bytesOfText('%PDF-1.7\n')];
  const places = new Map<number, { at: number; generation: number }>();
  let at = chunks[0]!.length;
  const add = (object: PdfObject, text: string): void => {
    places.set(object.id, { at, generation: object.generation });
    for (const chunk of objectBytes(object, text)) {
      chunks.push(chunk);
      at += chunk.length;
    }
  };
  for (const object of objects.values()) {
    const dict = dicts.get(object.id) ?? object.dict;
    add(object, dict ? writeDict(object.data ? new Map(dict).set('/Length', String(object.data.length)) : dict) : object.text);
  }
  const made = (id: number): PdfObject => ({ id, generation: 0, dict: null, text: '', data: null, broken: false });
  add(made(top), `<</Type /Pages /Count ${pages.length} /Kids [${pages.map((page) => `${page.id} ${page.generation} R`).join(' ')}]>>`);
  add(made(root), writeDict(catalog));

  const index = Array.from({ length: root + 1 }, (_, id) => {
    const place = places.get(id);
    return place ? `${String(place.at).padStart(10, '0')} ${String(place.generation).padStart(5, '0')} n \n` : '0000000000 65535 f \n';
  });
  const info = scan.trailer.get('/Info');
  chunks.push(bytesOfText(`xref\n0 ${root + 1}\n${index.join('')}trailer\n<</Size ${root + 1} /Root ${root} 0 R${info ? ` /Info ${info}` : ''}>>\nstartxref\n${at}\n%%EOF\n`));
  const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let to = 0;
  for (const chunk of chunks) {
    out.set(chunk, to);
    to += chunk.length;
  }
  return { bytes: out, pages: pages.length, lost: Math.max(0, expected - pages.length), weak };
}
