import { cleanPage, cleanRoot, hasGoodSize } from './clean.ts';
import { Colors } from './colors.ts';
import { FontCheck } from './fontCheck.ts';
import type { Level } from './level.ts';
import type { PdfObjects, Value } from './objects.ts';
import { PageCheck, type PageFault } from './pageCheck.ts';
import type { StandardFont, StandardName } from './standardFonts.ts';
import { aboutOf, archiveInfo, archiveXmp } from './xmp.ts';

/** Changes the objects of a PDF so that they follow the rules for archive files (PDF/A, ISO 19005). */

export interface ArchiveNeeds {
  level: Level;
  now: string;
  standard: ReadonlyMap<StandardName, StandardFont>;
  screen: Uint8Array;
  print: Uint8Array;
}

export interface ArchiveResult {
  /** One entry for each page. Null: the page is ready. */
  faults: (PageFault | null)[];
  /** Files inside the PDF that this level does not allow. */
  droppedFiles: number;
}

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

export function toArchive(objects: PdfObjects, pages: Value[], { level, now, standard, screen, print }: ArchiveNeeds): ArchiveResult {
  const root = objects.dict(objects.trailer['/Root'])!;
  const colors = new Colors(objects, print);
  const check = new PageCheck(objects, new FontCheck(objects, standard, level === '2u'), colors);
  const old = objects.data(root['/Metadata']);
  const info = objects.dict(objects.trailer['/Info']);
  const about = aboutOf(info ?? {}, old ? new TextDecoder().decode(old) : '');
  const droppedFiles = cleanRoot(objects, root, level === '3b');
  const faults = pages.map((ref) => {
    const page = objects.dict(ref)!;
    cleanPage(objects, page);
    return hasGoodSize(objects, page) ? check.check(page) : 'content';
  });
  check.prune();
  root['/Metadata'] = objects.add({ '/Type': '/Metadata', '/Subtype': '/XML' }, bytes(archiveXmp(about, level, now)));
  root['/OutputIntents'] = [objects.add({
    '/Type': '/OutputIntent', '/S': '/GTS_PDFA1', '/OutputConditionIdentifier': 'u:sRGB', '/Info': 'u:sRGB', '/DestOutputProfile': objects.add({ '/N': 3 }, screen),
  })];
  if (info) {
    for (const key of Object.keys(info)) delete info[key];
    Object.assign(info, archiveInfo(about, now));
  }
  return { faults, droppedFiles };
}
