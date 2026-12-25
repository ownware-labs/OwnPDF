import type { QpdfJson } from '../qpdfArgs.ts';

/** The objects of one PDF in the JSON form of qpdf. A name is a text with "/" in front, and "12 0 R" leads to another object. */

export type Value = null | boolean | number | string | Value[] | Dict;
export interface Dict { [key: string]: Value | undefined }
interface Entry { value?: Value; stream?: { dict: Dict; datafile?: string } }

const REFERENCE = /^\d+ \d+ R$/;
export const isReference = (value: Value | undefined): value is string => typeof value === 'string' && REFERENCE.test(value);
export const isDict = (value: Value | undefined): value is Dict => typeof value === 'object' && value !== null && !Array.isArray(value);

export class PdfObjects {
  readonly all: ReadonlyMap<string, Entry>;
  private readonly before = new Map<string, string>();
  private readonly fresh = new Map<string, { entry: Entry; data: Uint8Array | null }>();
  private readonly streams: ReadonlyMap<string, Uint8Array>;
  private last: number;

  constructor(json: QpdfJson, streams: ReadonlyMap<string, Uint8Array>) {
    const [{ maxobjectid }, objects] = json.qpdf;
    this.all = new Map(Object.entries(objects).map(([key, entry]) => [key.replace(/^obj:/, ''), entry as Entry]));
    this.streams = streams;
    this.last = maxobjectid;
  }

  private entry(ref: string): Entry | null {
    const added = this.fresh.get(ref);
    if (added) return added.entry;
    const entry = this.all.get(ref);
    if (!entry) return null;
    // What a caller changes in the object is found later by a look at its old form.
    if (!this.before.has(ref)) this.before.set(ref, JSON.stringify(entry));
    return entry;
  }

  /** The value itself, or the object that it leads to. A stream gives its settings. */
  get(value: Value | undefined): Value {
    let now = value;
    for (let i = 0; i < 20 && isReference(now); i += 1) {
      const entry: Entry | null = this.entry(now);
      now = entry?.stream ? entry.stream.dict : entry?.value;
    }
    return isReference(now) ? null : (now ?? null);
  }

  dict(value: Value | undefined): Dict | null {
    const found = this.get(value);
    return isDict(found) ? found : null;
  }

  list(value: Value | undefined): Value[] {
    const found = this.get(value);
    return Array.isArray(found) ? found : [];
  }

  name(value: Value | undefined): string {
    const found = this.get(value);
    return typeof found === 'string' ? found : '';
  }

  number(value: Value | undefined): number | null {
    const found = this.get(value);
    return typeof found === 'number' ? found : null;
  }

  isStream(value: Value | undefined): value is string { return isReference(value) && !!(this.fresh.get(value)?.entry ?? this.all.get(value))?.stream; }

  /** The unpacked data of a stream. */
  data(value: Value | undefined): Uint8Array | null { return isReference(value) ? (this.fresh.get(value)?.data ?? this.streams.get(value) ?? null) : null; }

  get trailer(): Dict { return (this.all.get('trailer')?.value ?? {}) as Dict; }

  add(value: Dict, data: Uint8Array | null = null): string {
    this.last += 1;
    const ref = `${this.last} 0 R`;
    this.fill(ref, value, data);
    return ref;
  }

  /** Gives an added object its content. */
  fill(ref: string, value: Dict, data: Uint8Array | null): void { this.fresh.set(ref, { entry: data ? { stream: { dict: value } } : { value }, data }); }

  /** The new and changed objects, for the change file. "path" says where the data of a new stream will be. */
  changes(path: (ref: string) => string): { last: number; objects: Record<string, object>; data: [string, Uint8Array][] } {
    const changed = [...this.before].flatMap(([ref, old]) => {
      const entry = this.all.get(ref)!;
      return JSON.stringify(entry) === old ? [] : [[ref, entry] as const];
    });
    const added = [...this.fresh].map(([ref, { entry, data }]) => [ref, data ? { stream: { ...entry.stream, datafile: path(ref) } } : entry] as const);
    return { last: this.last, objects: Object.fromEntries([...changed, ...added]), data: [...this.fresh].flatMap(([ref, { data }]) => (data ? [[path(ref), data] as [string, Uint8Array]] : [])) };
  }
}
