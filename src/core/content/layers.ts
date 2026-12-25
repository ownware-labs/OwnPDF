import { isReference, type PdfObjects, type Value } from '../archive/objects.ts';

/** Finds out which layers of a file nobody sees on the screen. */

const DEEPEST = 20;

export function hiddenLayers(objects: PdfObjects, root: Value | undefined): (layer: Value | undefined) => boolean {
  const all = objects.dict(objects.dict(root)?.['/OCProperties']);
  if (!all) return () => false;
  const view = objects.dict(all['/D']);
  const refs = (value: Value | undefined): string[] => objects.list(value).filter(isReference);
  const [on, off] = [new Set(refs(view?.['/ON'])), new Set(refs(view?.['/OFF']))];
  const usual = objects.name(view?.['/BaseState']) !== '/OFF';
  /** Layers that a reader sets from their use, such as "only for print". */
  const byUse = new Set(objects.list(view?.['/AS']).flatMap((entry) => (objects.name(objects.dict(entry)?.['/Event']) === '/View' ? refs(objects.dict(entry)?.['/OCGs']) : [])));
  const isOn = (ref: string): boolean => {
    const use = objects.name(objects.dict(objects.dict(objects.dict(ref)?.['/Usage'])?.['/View'])?.['/ViewState']);
    if (byUse.has(ref) && use) return use !== '/OFF';
    return off.has(ref) ? false : on.has(ref) || usual;
  };
  const isShown = (value: Value | undefined, depth = 0): boolean => {
    const layer = objects.dict(value);
    if (!layer || depth > DEEPEST) return true;
    if (objects.name(layer['/Type']) !== '/OCMD') return isReference(value) ? isOn(value) : true;
    const rule = objects.list(layer['/VE']);
    if (rule.length) return follows(rule, depth);
    const parts = Array.isArray(objects.get(layer['/OCGs'])) ? refs(layer['/OCGs']) : isReference(layer['/OCGs']) ? [layer['/OCGs']] : [];
    if (!parts.length) return true;
    const states = parts.map(isOn);
    switch (objects.name(layer['/P'])) {
      case '/AllOn': return states.every(Boolean);
      case '/AnyOff': return !states.every(Boolean);
      case '/AllOff': return !states.some(Boolean);
      default: return states.some(Boolean);
    }
  };
  const follows = ([kind, ...parts]: Value[], depth: number): boolean => {
    const values = parts.map((part) => (Array.isArray(objects.get(part)) ? depth > DEEPEST || follows(objects.list(part), depth + 1) : isShown(part, depth + 1)));
    return kind === '/Not' ? !values[0] : kind === '/Or' ? values.some(Boolean) : values.every(Boolean);
  };
  return (layer) => layer !== undefined && !isShown(layer);
}
