import { keepsAction, takeFromParent } from '../archive/clean.ts';
import type { Dict, PdfObjects, Value } from '../archive/objects.ts';
import { boundsOf, holds, overlaps } from '../content/areas.ts';
import type { Area } from '../layout/page.ts';

/** Takes out what a file says about itself and what no page shows. */

const PAGE_KEYS = new Set('Type Parent MediaBox Rotate Resources Contents Group Annots UserUnit'.split(' ').map((key) => `/${key}`));
const ROOT_KEYS = new Set('Type Pages PageLabels PageLayout Lang'.split(' ').map((key) => `/${key}`));
const TREE_KEYS = new Set('Type Parent Kids Count'.split(' ').map((key) => `/${key}`));
const LINK_KEYS = new Set('Type Subtype Rect Border BS C H F QuadPoints A Dest'.split(' ').map((key) => `/${key}`));
const BOOKMARK_KEYS = new Set('Title Parent Prev Next First Last Count A Dest C F'.split(' ').map((key) => `/${key}`));
const DEEPEST = 40;

const keepOnly = (dict: Dict, keys: ReadonlySet<string>): void => { for (const key of Object.keys(dict)) if (!keys.has(key)) delete dict[key]; };

/** Places in a file can have names, and a name can be the heading of a chapter. This gives the place itself. */
export function namedPlaces(objects: PdfObjects, root: Dict): (value: Value | undefined) => Value | null {
  const places = new Map<string, Value>();
  const read = (node: Dict | null, depth: number): void => {
    if (!node || depth > DEEPEST) return;
    const names = objects.list(node['/Names']);
    for (let i = 0; i + 1 < names.length; i += 2) places.set(objects.name(names[i]), names[i + 1]!);
    for (const kid of objects.list(node['/Kids'])) read(objects.dict(kid), depth + 1);
  };
  read(objects.dict(objects.dict(root['/Names'])?.['/Dests']), 0);
  for (const [name, value] of Object.entries(objects.dict(root['/Dests']) ?? {})) if (value !== undefined) places.set(name, value);
  return (value) => {
    const found = typeof objects.get(value) === 'string' ? places.get(objects.name(value)) : value;
    const place = objects.get(objects.dict(found)?.['/D'] ?? found);
    return Array.isArray(place) ? place : null;
  };
}

/** Gives a link or a bookmark the place itself. False: it leads nowhere. */
function settleTarget(objects: PdfObjects, owner: Dict, place: (value: Value | undefined) => Value | null): boolean {
  const action = objects.dict(owner['/A']);
  if (action?.['/S'] === '/GoTo' || owner['/Dest'] !== undefined) {
    const target = place(owner['/Dest'] ?? action?.['/D']);
    delete owner['/A'];
    delete owner['/Dest'];
    if (target) owner['/Dest'] = target;
    return target !== null;
  }
  return keepsAction(objects, owner) && owner['/A'] !== undefined;
}

const boxOf = (objects: PdfObjects, value: Value | undefined): Area | null => {
  const [a, b, c, d] = objects.list(value).map((part) => objects.number(part));
  return a == null || b == null || c == null || d == null ? null : boundsOf([[a, b], [c, d]]);
};

/** "visible" becomes the whole page. A link stays when it does not touch a hole. */
export function cleanPage(objects: PdfObjects, page: Dict, visible: Area, holes: Area[], place: (value: Value | undefined) => Value | null): void {
  takeFromParent(objects, page);
  keepOnly(page, PAGE_KEYS);
  page['/MediaBox'] = [visible.x, visible.y, visible.right, visible.bottom];
  const links = objects.list(page['/Annots']).filter((value) => {
    const link = objects.dict(value);
    const box = boxOf(objects, link?.['/Rect']);
    if (!link || !box || link['/Subtype'] !== '/Link' || !overlaps(box, visible) || holes.some((hole) => overlaps(box, hole) || holds(box, hole))) return false;
    keepOnly(link, LINK_KEYS);
    return settleTarget(objects, link, place);
  });
  if (links.length) page['/Annots'] = links;
  else delete page['/Annots'];
}

function cleanBookmarks(objects: PdfObjects, first: Value | undefined, place: (value: Value | undefined) => Value | null): void {
  const waiting = [first];
  const seen = new Set<Dict>();
  while (waiting.length) {
    const entry = objects.dict(waiting.pop());
    if (!entry || seen.has(entry)) continue;
    seen.add(entry);
    keepOnly(entry, BOOKMARK_KEYS);
    settleTarget(objects, entry, place);
    waiting.push(entry['/Next'], entry['/First']);
  }
}

/** Page settings can stand in the tree above the pages. Every page has its own copy now. */
function cleanTree(objects: PdfObjects, node: Dict | null, depth = 0): void {
  if (!node || depth > DEEPEST || !node['/Kids']) return;
  keepOnly(node, TREE_KEYS);
  for (const kid of objects.list(node['/Kids'])) cleanTree(objects, objects.dict(kid), depth + 1);
}

export function cleanRoot(objects: PdfObjects, root: Dict, keepBookmarks: boolean, place: (value: Value | undefined) => Value | null): void {
  const { '/Outlines': bookmarks } = root;
  const outlines = objects.dict(bookmarks);
  const direction = objects.name(objects.dict(root['/ViewerPreferences'])?.['/Direction']);
  keepOnly(root, ROOT_KEYS);
  if (direction) root['/ViewerPreferences'] = { '/Direction': direction };
  if (keepBookmarks && outlines) {
    cleanBookmarks(objects, outlines['/First'], place);
    keepOnly(outlines, new Set(['/Type', '/First', '/Last', '/Count']));
    root['/Outlines'] = bookmarks;
    root['/PageMode'] = '/UseOutlines';
  }
  cleanTree(objects, objects.dict(root['/Pages']));
  const info = objects.dict(objects.trailer['/Info']);
  if (info) keepOnly(info, new Set());
}
