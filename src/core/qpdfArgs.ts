import { formatPages } from './ranges.ts';
import type { Bookmark, Lock, PageRef } from './types.ts';

/** Where a page comes from, after images and blank pages became small PDF files. */
export interface SourcePage { path: string; page: number }
export interface SourceFile { path: string; password: string }

const passwordArgs = (password: string): string[] => (password ? [`--password=${password}`] : []);

/** "3 1-4" style page selection. Neighbours from the same file share one segment. */
export function pageArgs(pages: SourcePage[], passwords: ReadonlyMap<string, string>): string[] {
  const runs: { path: string; pages: number[] }[] = [];
  for (const { path, page } of pages) {
    const last = runs[runs.length - 1];
    if (last?.path === path) last.pages.push(page);
    else runs.push({ path, pages: [page] });
  }
  return runs.flatMap((run) => [run.path, ...passwordArgs(passwords.get(run.path) ?? ''), formatPages(run.pages, ',')]);
}

/** One option for each angle, with the page numbers of the new file. */
export function rotateArgs(pages: PageRef[]): string[] {
  return ([90, 180, 270] as const).flatMap((turn) => {
    const numbers = pages.flatMap((page, i) => ('turn' in page && page.turn === turn ? [i + 1] : []));
    return numbers.length ? [`--rotate=+${turn}:${formatPages(numbers, ',')}`] : [];
  });
}

/** With a primary file its title, outline and form data stay. Without one the new file starts empty. */
export function assembleArgs(primary: SourceFile | null, pages: string[], rotations: string[], out: string): string[] {
  const start = primary ? [...passwordArgs(primary.password), '--decrypt', primary.path] : ['--empty'];
  return [...start, '--pages', ...pages, '--', ...rotations, '--object-streams=generate', out];
}

/** Writes a whole file again without its password. Each page then holds its own size and rotation, and not a shared one. */
export const wholeArgs = (source: SourceFile, out: string, pages = '1-z'): string[] =>
  [...passwordArgs(source.password), '--decrypt', source.path, '--pages', source.path, ...passwordArgs(source.password), pages, '--', '--object-streams=generate', out];

/** Sets 256-bit AES with the given passwords and limits, or removes all protection. */
export function securityArgs(source: SourceFile, lock: Lock | null, out: string): string[] {
  const start = [...passwordArgs(source.password), source.path];
  if (!lock) return [...start, '--decrypt', '--object-streams=generate', out];
  const limits = [...(lock.print ? [] : ['--print=none']), ...(lock.copy ? [] : ['--extract=n']), ...(lock.change ? [] : ['--modify=none'])];
  return [...start, '--encrypt', `--user-password=${lock.open}`, `--owner-password=${lock.owner}`, '--bits=256', ...limits, '--', '--object-streams=generate', out];
}

/** Lays the pages of a second PDF, in order, over or under the given pages. */
export const layArgs = (path: string, layer: string, pages: number[], under: boolean, change: string | null, out: string): string[] =>
  [path, ...(change ? [`--update-from-json=${change}`] : []), under ? '--underlay' : '--overlay', layer, `--to=${formatPages(pages, ',')}`, '--from=1-z', '--', '--object-streams=generate', out];

type QpdfObject = { value?: Record<string, unknown>; stream?: { dict: Record<string, unknown> } };
export interface QpdfJson { pages: { object: string }[]; acroform?: { needappearances: boolean }; qpdf: [{ maxobjectid: number }, Record<string, QpdfObject>] }

/** A change file for "--update-from-json". The key of each object is its number, such as "12 0 R". */
export function changeFile(maxobjectid: number, objects: Record<string, object>): object {
  return { version: 2, qpdf: [{ jsonversion: 2, pdfversion: '1.7', maxobjectid }, Object.fromEntries(Object.entries(objects).map(([ref, value]) => [`obj:${ref}`, value]))] };
}

/** Builds the change file that adds a flat outline to a PDF. Input and output are qpdf JSON version 2. */
export function outlineUpdate(json: QpdfJson, bookmarks: Bookmark[]): object {
  const [{ maxobjectid }, objects] = json.qpdf;
  const rootRef = objects.trailer?.value?.['/Root'];
  const root = objects[`obj:${String(rootRef)}`]?.value;
  if (!root || !bookmarks.length) throw new Error('No document root');
  const ref = (n: number) => `${maxobjectid + 1 + n} 0 R`;
  const entries = bookmarks.map((mark, i) => [ref(i + 1), {
    value: {
      '/Title': `u:${mark.title}`, '/Parent': ref(0), '/Dest': [json.pages[mark.page - 1]!.object, '/Fit'],
      ...(i > 0 && { '/Prev': ref(i) }), ...(i < bookmarks.length - 1 && { '/Next': ref(i + 2) }),
    },
  }]);
  const outline = { '/Type': '/Outlines', '/First': ref(1), '/Last': ref(bookmarks.length), '/Count': bookmarks.length };
  return changeFile(maxobjectid + bookmarks.length + 1, {
    [String(rootRef)]: { value: { ...root, '/Outlines': ref(0) } }, [ref(0)]: { value: outline }, ...Object.fromEntries(entries),
  });
}
