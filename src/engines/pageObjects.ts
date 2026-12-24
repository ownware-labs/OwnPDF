import type { PageObject } from '../core/boxes.ts';
import { changeFile, type QpdfJson } from '../core/qpdfArgs.ts';
import type { Qpdf } from './qpdf.ts';

/** Reads and changes parts of a PDF through the JSON form of qpdf. */

export function readJson(qpdf: Qpdf, path: string, args: string[]): QpdfJson {
  // A long file needs one argument for each page. A file with arguments has no limit.
  qpdf.write('/args', new TextEncoder().encode(['--json=2', ...args, path, '/read.json'].join('\n')));
  qpdf.run(['@/args']);
  const json = JSON.parse(new TextDecoder().decode(qpdf.read('/read.json'))) as QpdfJson;
  qpdf.remove('/read.json');
  return json;
}

export interface Pages { last: number; pages: PageObject[] }

export function readPages(qpdf: Qpdf, path: string): Pages {
  const refs = readJson(qpdf, path, ['--json-key=pages']).pages.map((page) => page.object);
  const [{ maxobjectid }, objects] = readJson(qpdf, path, ['--json-key=qpdf', ...[...new Set(refs)].map((ref) => `--json-object=${ref.split(' ')[0]}`)]).qpdf;
  return { last: maxobjectid, pages: refs.map((ref) => ({ ref, value: objects[`obj:${ref}`]!.value! })) };
}

/** Writes a change file and returns its path. */
export function writeChange(qpdf: Qpdf, last: number, objects: Record<string, object>): string {
  qpdf.write('/change.json', new TextEncoder().encode(JSON.stringify(changeFile(last, objects))));
  return '/change.json';
}
