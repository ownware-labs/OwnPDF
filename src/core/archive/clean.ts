import { isDict, isReference, type Dict, type PdfObjects, type Value } from './objects.ts';

/** Takes everything out of a file that depends on another program, on the network or on a reader with special features. */

const PAGE_KEYS = new Set('Type Parent MediaBox CropBox BleedBox TrimBox ArtBox Rotate Resources Contents Group Annots StructParents Tabs UserUnit'.split(' ').map((key) => `/${key}`));
const ROOT_KEYS = new Set('Type Pages PageLabels Dests ViewerPreferences PageLayout PageMode Outlines StructTreeRoot MarkInfo Lang OCProperties'.split(' ').map((key) => `/${key}`));
const ACTIONS = new Set(['/GoTo', '/GoToR', '/URI', '/Named']);
const PLACES = new Set(['/NextPage', '/PrevPage', '/FirstPage', '/LastPage']);
const PRINTS = 4;
/** The note does not grow or turn with the page. */
const KEEPS_SIZE = 24;
const OLDEST_TREE = 40;

/** Only actions that lead to a page or an address can stay. A chain of actions loses all but the first one. */
export function keepsAction(objects: PdfObjects, owner: Dict): boolean {
  const action = objects.dict(owner['/A']);
  if (!owner['/A']) return true;
  const kind = objects.name(action?.['/S']);
  if (!action || !ACTIONS.has(kind) || (kind === '/Named' && !PLACES.has(objects.name(action['/N'])))) {
    delete owner['/A'];
    return false;
  }
  delete action['/Next'];
  return true;
}

const isNote = (comment: Dict): boolean => comment['/Subtype'] === '/Text' && Array.isArray(comment['/Rect']);

/** The words of a sticky note are not on the page. Without its own drawing the note stays apart when all other comments become part of the page. */
export function keepNotes(objects: PdfObjects): void {
  for (const [ref, { value }] of objects.all) if (isDict(value) && value['/AP'] && isNote(value)) delete objects.dict(ref)!['/AP'];
}

/** An archive file must hold the drawing of each note. */
const NOTE = '1 .82 .2 rg .2 .2 .2 RG 1 w .5 .5 19 19 re B 4 14 m 16 14 l 4 10 m 16 10 l 4 6 m 11 6 l S';

function settleNote(objects: PdfObjects, note: Dict): void {
  const kept = ['/Type', '/Subtype', '/Rect', '/Contents', '/T', '/M', '/NM', '/C', '/Name', '/CreationDate', '/Subj'];
  for (const key of Object.keys(note)) if (!kept.includes(key)) delete note[key];
  const drawing = objects.add({ '/Type': '/XObject', '/Subtype': '/Form', '/BBox': [0, 0, 20, 20], '/Resources': {} }, new TextEncoder().encode(NOTE));
  Object.assign(note, { '/AP': { '/N': drawing }, '/F': PRINTS + KEEPS_SIZE });
}

const FROM_PARENT = ['/Resources', '/MediaBox', '/CropBox', '/Rotate'];
/** The shortest and the longest side that the standard allows, in points. */
const [SHORTEST, LONGEST] = [3, 14_400];

const copyOf = (value: Value): Value => JSON.parse(JSON.stringify(value)) as Value;

/** A page can take some settings from the list that it belongs to. Here it gets its own copy. */
export function takeFromParent(objects: PdfObjects, page: Dict): void {
  for (const key of FROM_PARENT) {
    let parent = objects.dict(page['/Parent']);
    for (let i = 0; i < OLDEST_TREE && parent && page[key] === undefined; i += 1) {
      if (parent[key] !== undefined) page[key] = copyOf(parent[key]);
      parent = objects.dict(parent['/Parent']);
    }
  }
}

/** False: the page is too small or too large for an archive file. */
export function hasGoodSize(objects: PdfObjects, page: Dict): boolean {
  const fits = (key: string): boolean => {
    const [left = 0, bottom = 0, right = 0, top = 0] = objects.list(page[key]).map((value) => objects.number(value) ?? 0);
    return [Math.abs(right - left), Math.abs(top - bottom)].every((side) => side >= SHORTEST && side <= LONGEST);
  };
  for (const key of ['/TrimBox', '/BleedBox', '/ArtBox']) if (page[key] && !fits(key)) delete page[key];
  return fits('/MediaBox') && (!page['/CropBox'] || fits('/CropBox'));
}

export function cleanPage(objects: PdfObjects, page: Dict): void {
  takeFromParent(objects, page);
  for (const key of Object.keys(page)) if (!PAGE_KEYS.has(key)) delete page[key];
  const links = objects.list(page['/Annots']).filter((value) => {
    const link = objects.dict(value);
    if (link && isNote(link)) {
      settleNote(objects, link);
      return true;
    }
    if (link?.['/Subtype'] !== '/Link' || !keepsAction(objects, link)) return false;
    delete link['/AA'];
    delete link['/AP'];
    delete link['/PA'];
    link['/F'] = PRINTS;
    return true;
  });
  if (links.length) page['/Annots'] = links;
  else delete page['/Annots'];
}

function cleanOutline(objects: PdfObjects, root: Dict): void {
  const waiting: (Value | undefined)[] = [objects.dict(root['/Outlines'])?.['/First']];
  const seen = new Set<Dict>();
  while (waiting.length) {
    const entry = objects.dict(waiting.pop());
    if (!entry || seen.has(entry)) continue;
    seen.add(entry);
    keepsAction(objects, entry);
    waiting.push(entry['/Next'], entry['/First']);
  }
}

/** Layers need a name for each view, and a list of layers must be complete. */
function cleanLayers(objects: PdfObjects, root: Dict): void {
  const layers = objects.dict(root['/OCProperties']);
  if (!layers) return;
  const all = objects.list(layers['/OCGs']).filter(isReference);
  const inOrder = (value: Value | undefined): string[] => objects.list(value).flatMap((part) => (isReference(part) && all.includes(part) ? [part] : Array.isArray(objects.get(part)) ? inOrder(part) : []));
  [layers['/D'], ...objects.list(layers['/Configs'])].forEach((value, i) => {
    const view = objects.dict(value);
    if (!view) return;
    view['/Name'] = `u:${i ? `View ${i + 1}` : 'View'}`;
    delete view['/AS'];
    if (view['/Order'] && new Set(inOrder(view['/Order'])).size !== all.length) delete view['/Order'];
  });
  if (!objects.dict(layers['/D'])) layers['/D'] = { '/Name': 'u:View' };
}

/** All files that are inside the PDF. */
function attachments(objects: PdfObjects, node: Dict | null, depth = 0): Value[] {
  if (!node || depth > OLDEST_TREE) return [];
  const names = objects.list(node['/Names']);
  return [...names.filter((_, i) => i % 2 === 1), ...objects.list(node['/Kids']).flatMap((kid) => attachments(objects, objects.dict(kid), depth + 1))];
}

/** Level 3 lets other files stay inside, when each one says what it is. */
function describeFiles(objects: PdfObjects, files: Value[]): string[] {
  return files.flatMap((value) => {
    const file = objects.dict(value);
    const inside = objects.dict(file?.['/EF']);
    const data = inside?.['/F'] ?? inside?.['/UF'];
    const settings = objects.dict(data);
    if (!file || !data || !settings) return [];
    const name = file['/UF'] ?? file['/F'] ?? 'u:file';
    for (const key of Object.keys(file)) if (!['/Desc', '/AFRelationship'].includes(key)) delete file[key];
    Object.assign(file, { '/Type': '/Filespec', '/F': name, '/UF': name, '/EF': { '/F': data, '/UF': data } });
    file['/AFRelationship'] ??= '/Unspecified';
    settings['/Type'] = '/EmbeddedFile';
    settings['/Subtype'] ??= '/application/octet-stream';
    return [isReference(value) ? value : objects.add(file)];
  });
}

/** Cleans the parts that belong to the whole file. Returns the number of files that had to go. */
export function cleanRoot(objects: PdfObjects, root: Dict, keepFiles: boolean): number {
  const names = objects.dict(root['/Names']);
  const files = attachments(objects, objects.dict(names?.['/EmbeddedFiles']));
  for (const key of Object.keys(root)) if (!ROOT_KEYS.has(key)) delete root[key];
  const next: Dict = {};
  if (names?.['/Dests']) next['/Dests'] = names['/Dests'];
  const kept = keepFiles ? describeFiles(objects, files) : [];
  if (kept.length) {
    next['/EmbeddedFiles'] = { '/Names': kept.flatMap((ref, i) => [`u:${String(i + 1).padStart(5, '0')}`, ref]) };
    root['/AF'] = kept;
  }
  if (Object.keys(next).length) root['/Names'] = next;
  cleanOutline(objects, root);
  cleanLayers(objects, root);
  for (const [ref, { value, stream }] of objects.all) {
    const settings = stream?.dict ?? value;
    if (!isDict(settings) || !(settings['/Metadata'] || settings['/AA'])) continue;
    const own = objects.dict(ref)!;
    delete own['/Metadata'];
    delete own['/AA'];
  }
  return files.length - kept.length;
}
