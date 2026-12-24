import { placingPage, restorePage } from '../core/boxes.ts';
import { layArgs } from '../core/qpdfArgs.ts';
import { readPages, writeChange } from './pageObjects.ts';
import type { Qpdf } from './qpdf.ts';
import { OUT } from './sources.ts';

/** Puts the pages of a small PDF, in order, on the given pages of a file. The pages of the original stay as they are: the marks come as a second layer. */
export function layOver(qpdf: Qpdf, path: string, layer: Uint8Array, on: number[], under: boolean): Uint8Array<ArrayBuffer> {
  const { last, pages } = readPages(qpdf, path);
  qpdf.write('/layer.pdf', layer);
  const placing = pages.flatMap(({ ref, value }, i) => {
    const next = on.includes(i + 1) ? placingPage(value) : null;
    return next ? [[ref, { value: next }] as const] : [];
  });
  const change = placing.length ? writeChange(qpdf, last, Object.fromEntries(placing)) : null;
  qpdf.run(layArgs(path, '/layer.pdf', on, under, change, OUT));
  if (!change) return qpdf.read(OUT);
  const changed = new Set(placing.map(([ref]) => ref));
  const now = readPages(qpdf, OUT);
  const back = pages.flatMap((page, i) => (changed.has(page.ref) ? [[now.pages[i]!.ref, { value: restorePage(now.pages[i]!.value, page.value) }] as const] : []));
  qpdf.run([OUT, `--update-from-json=${writeChange(qpdf, now.last, Object.fromEntries(back))}`, '--object-streams=generate', '/back.pdf']);
  return qpdf.read('/back.pdf');
}
