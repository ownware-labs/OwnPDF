import { isDict, isReference, type Dict, type PdfObjects, type Value } from './objects.ts';

/** An archive file must say what each color means. RGB and grey get their meaning from the profile of the whole file, and print colors from a second profile. */

const LARGEST_VERSION = 4;
const COMPONENTS: Record<string, number> = { 'GRAY': 1, 'RGB ': 3, 'Lab ': 3, 'CMYK': 4 };
const CLASSES = new Set(['scnr', 'mntr', 'prtr', 'spac']);
/** These names of inks are known everywhere. All others must have a description. */
const USUAL_INKS = new Set(['/Cyan', '/Magenta', '/Yellow', '/Black', '/None']);
const text = (data: Uint8Array, at: number): string => String.fromCharCode(...data.subarray(at, at + 4));

/** A profile that readers can use, for this number of color parts. */
export function isGoodProfile(data: Uint8Array | null, parts: number | null): boolean {
  return !!data && data.length > 128 && text(data, 36) === 'acsp' && data[8]! <= LARGEST_VERSION && CLASSES.has(text(data, 12)) && COMPONENTS[text(data, 16)] === parts;
}

export class Colors {
  private readonly objects: PdfObjects;
  private readonly profile: Uint8Array;
  private readonly inks = new Map<string, { look: string; name: string }[]>();
  private readonly seen = new Map<Value[], boolean>();
  private print: Value[] | null = null;

  /** "profile" gives a meaning to print colors that have none. */
  constructor(objects: PdfObjects, profile: Uint8Array) {
    this.objects = objects;
    this.profile = profile;
  }

  /** Print colors with their meaning. */
  get printSpace(): Value[] {
    return (this.print ??= ['/ICCBased', this.objects.add({ '/N': 4 }, this.profile)]);
  }

  /** Corrects the color settings of a picture, a group or a shading. False: an archive file cannot hold these colors. */
  settle(owner: Dict, key: string): boolean {
    const value = owner[key];
    if (value === undefined) return true;
    const next = this.space(value);
    if (next === null) return false;
    owner[key] = next;
    return true;
  }

  space(value: Value | undefined): Value | null {
    const found = this.objects.get(value);
    if (typeof found === 'string') return found === '/DeviceCMYK' ? this.printSpace : /^\/(DeviceGray|DeviceRGB|Pattern)$/.test(found) ? found : null;
    if (!Array.isArray(found)) return null;
    if (!this.seen.has(found)) {
      this.seen.set(found, true);
      this.seen.set(found, this.family(found));
    }
    // A profile that cannot be used gives its place to a plain color space of the same size.
    return this.seen.get(found) ? (found[0] === '/ICCBased' || !isReference(value) ? (found.length === 1 ? found[0]! : found) : value) : null;
  }

  private family(space: Value[]): boolean {
    switch (space[0]) {
      case '/DeviceGray': case '/DeviceRGB': return true;
      case '/DeviceCMYK': space.splice(0, 1, ...this.printSpace); return true;
      case '/CalGray': case '/CalRGB': case '/Lab': return true;
      case '/Pattern': return space.length < 2 || this.inside(space, 1);
      case '/Indexed': return this.inside(space, 1);
      case '/Separation': return this.inside(space, 2) && this.ink(space);
      case '/DeviceN': return this.inside(space, 2) && this.manyInks(space);
      case '/ICCBased': {
        const settings = this.objects.dict(space[1]);
        const parts = this.objects.number(settings?.['/N']);
        if (settings) delete settings['/Alternate'];
        if (isGoodProfile(this.objects.data(space[1]), parts)) return true;
        const plain = parts === 1 ? ['/DeviceGray'] : parts === 3 ? ['/DeviceRGB'] : parts === 4 ? this.printSpace : null;
        if (plain) space.splice(0, space.length, ...plain);
        return !!plain;
      }
      default: return false;
    }
  }

  private inside(space: Value[], at: number): boolean {
    const next = this.space(space[at]);
    if (next !== null) space[at] = next;
    return next !== null;
  }

  /** One name of an ink has one look in the whole file. A second look gets a second name. */
  private ink(space: Value[]): boolean {
    const name = this.objects.name(space[1]);
    if (name === '/All' || name === '/None') return true;
    const known = this.inks.get(name) ?? [];
    this.inks.set(name, known);
    const look = this.look(space.slice(2));
    let same = known.find((entry) => entry.look === look);
    if (!same) {
      same = { look, name: name.startsWith('n:') || known.length ? `${name.startsWith('n:') ? `/Ink ${this.inks.size}` : name} ${known.length + 1}` : name };
      known.push(same);
    }
    space[1] = same.name;
    return true;
  }

  private look(value: Value, depth = 0): string {
    const found = this.objects.get(value);
    if (this.objects.isStream(value) || depth > 6 || typeof found !== 'object' || found === null) return JSON.stringify(this.objects.isStream(value) ? value : found);
    return Array.isArray(found) ? `[${found.map((part) => this.look(part, depth + 1)).join()}]` : `{${Object.entries(found).map(([key, part]) => `${key}${this.look(part ?? null, depth + 1)}`).join()}}`;
  }

  private manyInks(space: Value[]): boolean {
    const { objects } = this;
    const names = objects.list(space[1]).map((name) => objects.name(name));
    const settings = objects.dict(space[4]);
    const own = objects.dict(settings?.['/Colorants']) ?? {};
    const process = objects.dict(settings?.['/Process']);
    const parts = new Set([...USUAL_INKS, ...Object.keys(own), ...objects.list(process?.['/Components']).map((name) => objects.name(name))]);
    if (names.length > 32 || names.some((name) => name.startsWith('n:') || !parts.has(name))) return false;
    if (process && !this.settle(process, '/ColorSpace')) return false;
    return Object.keys(own).every((name) => this.settle(own, name) && isDict(own));
  }
}
