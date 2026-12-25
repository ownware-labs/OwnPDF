import { isDict, isReference, type Dict, type PdfObjects, type Value } from '../archive/objects.ts';
import { usageOf, type Resource } from './usage.ts';

/** Keeps only the resources that the commands use. All others would stay in the file although no page shows them. */

const KINDS: Resource[] = ['Font', 'XObject', 'ExtGState', 'ColorSpace', 'Pattern', 'Shading', 'Properties'];
/** These hold notes of other programs, other versions of the same picture, or words for screen readers. */
const ASIDE = ['/Metadata', '/PieceInfo', '/LastModified', '/Alternates', '/OPI', '/OC', '/StructParent', '/StructParents', '/AF', '/Name'];
/** Takes the place of a font that writes nothing any more, because the commands still name it. */
const EMPTY_FONT: Dict = { '/Type': '/Font', '/Subtype': '/Type1', '/BaseFont': '/Helvetica' };
interface Used { names: Record<Resource, Set<string>>; writing: Set<string>; borrows: boolean }

export class Pruner {
  private readonly objects: PdfObjects;
  private readonly done = new Set<Dict>();
  constructor(objects: PdfObjects) { this.objects = objects; }

  /** The resources that this content needs. The old list stays as it is, because other pages can share it. */
  needed(content: Uint8Array, resources: Dict): Dict {
    const { objects } = this;
    const used = this.used([content], resources);
    const out: Dict = {};
    for (const kind of KINDS) {
      const list = objects.dict(resources[`/${kind}`]) ?? {};
      const kept: Dict = {};
      for (const [name, value] of Object.entries(list)) {
        if (!used.names[kind].has(name) && !name.startsWith('/Default')) continue;
        kept[name] = kind === 'Properties' ? this.plainLayer(value) : kind === 'Font' && !used.borrows && !used.writing.has(name) ? EMPTY_FONT : value;
        this.clean(kind, kept[name]);
      }
      if (Object.keys(kept).length) out[`/${kind}`] = kept;
    }
    return out;
  }

  /** Parts without a list of their own take their resources from this list too. */
  private used(contents: Uint8Array[], resources: Dict): Used {
    const { objects } = this;
    const out: Used = { names: { Font: new Set(), XObject: new Set(), ExtGState: new Set(), ColorSpace: new Set(), Pattern: new Set(), Shading: new Set(), Properties: new Set() }, writing: new Set(), borrows: false };
    const [waiting, seen] = [[...contents], new Set<Dict>()];
    const isNew = (part: Dict | null): part is Dict => part !== null && !part['/Resources'] && !seen.has(part) && Boolean(seen.add(part));
    for (let content = waiting.pop(); content; content = waiting.pop()) {
      const { names, fonts, borrowsFont } = usageOf(content);
      for (const kind of KINDS) for (const name of names[kind]) out.names[kind].add(name);
      for (const [name, { shown, hidden }] of fonts) if (shown.size + hidden.size) out.writing.add(name);
      out.borrows ||= borrowsFont;
      for (const name of names.XObject) {
        const ref = objects.dict(resources['/XObject'])?.[name];
        const part = objects.dict(ref);
        if (part?.['/Subtype'] === '/Form' && isNew(part)) waiting.push(...[objects.data(ref)].flatMap((data) => data ?? []));
      }
      for (const name of names.Font) {
        const font = objects.dict(objects.dict(resources['/Font'])?.[name]);
        if (font?.['/Subtype'] === '/Type3' && isNew(font)) waiting.push(...this.drawings(font));
      }
    }
    return out;
  }

  private drawings(font: Dict): Uint8Array[] { return Object.values(this.objects.dict(font['/CharProcs']) ?? {}).flatMap((ref) => this.objects.data(ref) ?? []); }

  /** Only the name of a layer is left, and it says nothing. */
  private plainLayer(value: Value | undefined): Dict {
    const layer = this.objects.dict(value);
    return layer && ['/OCG', '/OCMD'].includes(this.objects.name(layer['/Type'])) ? { '/Type': '/OCG', '/Name': 'u:Layer' } : {};
  }

  /** Goes into groups, patterns, masks and drawn fonts. */
  private clean(kind: Resource, value: Value | undefined): void {
    const { objects } = this;
    const part = objects.dict(value);
    if (!part || this.done.has(part)) return;
    this.done.add(part);
    if (kind === 'XObject') for (const key of ASIDE) delete part[key];
    if (kind === 'ExtGState') this.clean('XObject', objects.dict(part['/SMask'])?.['/G']);
    const own = objects.dict(part['/Resources']);
    if (!own) return;
    const contents = kind === 'Font' ? this.drawings(part) : [isReference(value) ? objects.data(value) : null].flatMap((data) => data ?? []);
    if (contents.length) part['/Resources'] = this.needed(joined(contents), own);
  }
}

/** One stream from many. A command can start in one part and end in the next one. */
export function joined(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length + 1, 0)).fill(10);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length + 1;
  }
  return out;
}

/** All commands of a page in one stream. */
export const contentOf = (objects: PdfObjects, page: Dict): Uint8Array => {
  const contents = Array.isArray(objects.get(page['/Contents'])) ? objects.list(page['/Contents']) : [page['/Contents'] ?? null];
  return joined(contents.flatMap((part) => objects.data(part) ?? []));
};

/** Takes the notes of other programs out of every object. */
export function dropNotes(objects: PdfObjects): void {
  for (const [ref, { value, stream }] of objects.all) {
    const dict = stream?.dict ?? value;
    if (!isDict(dict) || !(dict['/Metadata'] || dict['/PieceInfo'])) continue;
    const own = objects.dict(ref)!;
    delete own['/Metadata'];
    delete own['/PieceInfo'];
  }
}
