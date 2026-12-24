import { usageOf, type Resource, type Usage } from '../content/usage.ts';
import type { Colors } from './colors.ts';
import type { FontCheck } from './fontCheck.ts';
import { isPlainJpx } from './jpx.ts';
import { isDict, type Dict, type PdfObjects, type Value } from './objects.ts';

/** Goes through all that a page draws. It corrects what it can, and says if the page can stay as it is. */

/** "font": a font is not in the file or has faults. "content": the page uses something that no archive file may hold. */
export type PageFault = 'font' | 'content';

const BLENDS = new Set('Normal Compatible Multiply Screen Overlay Darken Lighten ColorDodge ColorBurn HardLight SoftLight Difference Exclusion Hue Saturation Color Luminosity'.split(' ').map((name) => `/${name}`));
const INTENTS = new Set(['/RelativeColorimetric', '/AbsoluteColorimetric', '/Perceptual', '/Saturation']);
const DEVICE_KEYS = ['/TR', '/TR2', '/HT', '/HTO', '/HTP', '/OPM', '/BG', '/UCR'];
const BAD_FILTERS = new Set(['/LZWDecode', '/Crypt']);
const KINDS: Resource[] = ['Font', 'XObject', 'ExtGState', 'ColorSpace', 'Pattern', 'Shading', 'Properties'];
const NOT_WRITTEN = { shown: new Set<string>(), hidden: new Set<string>() };

function joined(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length + 1, 0)).fill(10);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length + 1;
  }
  return out;
}

export class PageCheck {
  private readonly objects: PdfObjects;
  private readonly fonts: FontCheck;
  private readonly colors: Colors;
  private readonly parts = new Map<Dict, PageFault | null>();
  /** The names that something uses, for each list of resources. */
  private readonly used = new Map<Dict, Set<string>>();

  constructor(objects: PdfObjects, fonts: FontCheck, colors: Colors) {
    this.objects = objects;
    this.fonts = fonts;
    this.colors = colors;
  }

  check(page: Dict): PageFault | null {
    const { objects } = this;
    const contents = Array.isArray(objects.get(page['/Contents'])) ? objects.list(page['/Contents']) : [page['/Contents'] ?? null];
    const data = contents.flatMap((part) => objects.data(part) ?? []);
    page['/Resources'] ??= {};
    if (!this.group(page)) return 'content';
    return this.draws(usageOf(joined(data)), page['/Resources']);
  }

  /** Takes away the entries that nothing uses. They can hold faults that no reader ever meets. */
  prune(): void {
    for (const [list, names] of this.used) for (const name of Object.keys(list)) if (!names.has(name) && !name.startsWith('/Default')) delete list[name];
  }

  private group(owner: Dict): boolean {
    const group = this.objects.dict(owner['/Group']);
    return !group || this.colors.settle(group, '/CS');
  }

  private draws(usage: Usage, place: Value): PageFault | null {
    if (usage.odd || usage.borrowsFont) return 'content';
    const { objects } = this;
    const resources = objects.dict(place);
    if (!resources) return 'content';
    if (usage.cmyk) {
      const spaces = objects.dict(resources['/ColorSpace']) ?? {};
      if (!resources['/ColorSpace']) resources['/ColorSpace'] = spaces;
      spaces['/DefaultCMYK'] = this.colors.printSpace;
    }
    for (const kind of KINDS) {
      const list = objects.dict(resources[`/${kind}`]);
      if (list && !this.used.has(list)) this.used.set(list, new Set());
      for (const name of usage.names[kind]) {
        if (!list || list[name] === undefined) return 'content';
        this.used.get(list)!.add(name);
        const fault = kind === 'Font' ? this.font(list[name], usage.fonts.get(name) ?? NOT_WRITTEN, place) : this.resource(kind, list, name, place);
        if (fault) return fault;
      }
    }
    return null;
  }

  private font(value: Value, written: typeof NOT_WRITTEN, place: Value): PageFault | null {
    if (!written.shown.size && !written.hidden.size) return this.objects.dict(value) ? null : 'content';
    if (!this.fonts.allows(value, written)) return 'font';
    const font = this.objects.dict(value)!;
    return font['/Subtype'] === '/Type3' ? this.once(font, () => {
      font['/Resources'] ??= place;
      const drawings = Object.values(this.objects.dict(font['/CharProcs']) ?? {});
      return drawings.map((drawing) => this.draws(usageOf(this.objects.data(drawing) ?? new Uint8Array()), font['/Resources']!)).find((fault) => fault) ?? null;
    }) : null;
  }

  private once(part: Dict, look: () => PageFault | null): PageFault | null {
    if (!this.parts.has(part)) {
      // A part that draws itself again would never end.
      this.parts.set(part, null);
      this.parts.set(part, look());
    }
    return this.parts.get(part)!;
  }

  private resource(kind: Resource, list: Dict, name: string, place: Value): PageFault | null {
    const { objects, colors } = this;
    if (kind === 'Properties') return null;
    if (kind === 'ColorSpace') return colors.settle(list, name) ? null : 'content';
    const value = list[name]!;
    const part = objects.dict(value);
    if (!part) return 'content';
    return this.once(part, () => {
      if (kind === 'ExtGState') return this.state(part, place);
      if (kind === 'Shading') return colors.settle(part, '/ColorSpace') ? null : 'content';
      if (kind === 'Pattern') return this.pattern(value, part, place);
      return part['/Subtype'] === '/Image' ? this.picture(value, part) : part['/Subtype'] === '/Form' ? this.form(value, part, place) : 'content';
    });
  }

  private state(state: Dict, place: Value): PageFault | null {
    const { objects } = this;
    for (const key of DEVICE_KEYS) delete state[key];
    if (state['/Font']) return 'content';
    if (state['/RI'] && !INTENTS.has(objects.name(state['/RI']))) delete state['/RI'];
    if (state['/BM']) {
      const names = [objects.get(state['/BM'])].flat().map((name) => objects.name(name));
      state['/BM'] = names.find((name) => BLENDS.has(name)) ?? '/Normal';
    }
    const mask = objects.dict(state['/SMask']);
    const form = objects.dict(mask?.['/G']);
    return mask ? (form ? this.once(form, () => this.form(mask['/G']!, form, place)) : 'content') : null;
  }

  private pattern(value: Value, pattern: Dict, place: Value): PageFault | null {
    const { objects, colors } = this;
    if (objects.isStream(value)) {
      pattern['/Resources'] ??= place;
      return this.draws(usageOf(objects.data(value) ?? new Uint8Array()), pattern['/Resources']);
    }
    const [shading, state] = [objects.dict(pattern['/Shading']), objects.dict(pattern['/ExtGState'])];
    if (!shading || !colors.settle(shading, '/ColorSpace')) return 'content';
    return state ? this.state(state, place) : null;
  }

  private form(value: Value, form: Dict, place: Value): PageFault | null {
    if (form['/PS'] || form['/Subtype2']) return 'content';
    delete form['/Ref'];
    delete form['/OPI'];
    delete form['/PieceInfo'];
    form['/Resources'] ??= place;
    return this.group(form) ? this.draws(usageOf(this.objects.data(value) ?? new Uint8Array()), form['/Resources']) : 'content';
  }

  private picture(value: Value, picture: Dict): PageFault | null {
    const { objects, colors } = this;
    for (const key of ['/Alternates', '/OPI', '/Interpolate']) delete picture[key];
    if (picture['/Intent'] && !INTENTS.has(objects.name(picture['/Intent']))) delete picture['/Intent'];
    const filters = [objects.get(picture['/Filter'])].flat().map((filter) => objects.name(filter));
    if (picture['/F'] || filters.some((filter) => BAD_FILTERS.has(filter))) return 'content';
    const jpx = filters.includes('/JPXDecode');
    if (jpx && !isPlainJpx(objects.data(value) ?? new Uint8Array())) return 'content';
    if (!jpx && picture['/ImageMask'] !== true && !colors.settle(picture, '/ColorSpace')) return 'content';
    if (jpx && picture['/ColorSpace'] && !colors.settle(picture, '/ColorSpace')) return 'content';
    for (const key of ['/SMask', '/Mask']) {
      const inner = objects.isStream(picture[key]) ? objects.dict(picture[key]) : null;
      const fault = inner && this.once(inner, () => this.picture(picture[key]!, inner));
      if (fault) return fault;
    }
    return isDict(picture) ? null : 'content';
  }
}
