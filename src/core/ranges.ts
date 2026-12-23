import { Problem } from './errors.ts';

export interface Range { from: number; to: number }

/** Reads text such as "1, 5-8, 12-". A range can run backwards. Full-width signs from Chinese keyboards work too. */
export function parseRanges(text: string, pageCount: number): Range[] {
  const clean = text.normalize('NFKC').replace(/[、;；]/g, ',').replace(/[–—~]/g, '-').trim();
  const parts = clean.split(',').map((part) => part.trim()).filter(Boolean);
  if (!parts.length) throw new Problem('pick-pages');
  return parts.map((part) => {
    const match = /^(\d+)(?:\s*(-)\s*(\d+)?)?$/.exec(part);
    if (!match) throw new Problem('bad-range', part);
    const from = Number(match[1]);
    const to = match[2] ? (match[3] ? Number(match[3]) : pageCount) : from;
    if (from < 1 || to < 1 || from > pageCount || to > pageCount) throw new Problem('range-outside', part);
    return { from, to };
  });
}

export function rangePages({ from, to }: Range): number[] {
  const step = from <= to ? 1 : -1;
  return Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + i * step);
}

export const rangesToPages = (ranges: Range[]): number[] => ranges.flatMap(rangePages);

/** Writes page numbers as short text: [1,2,3,7] becomes "1-3, 7". Keeps the given order. */
export function formatPages(pages: number[], separator = ', '): string {
  const out: string[] = [];
  for (let i = 0; i < pages.length; ) {
    let end = i;
    while (end + 1 < pages.length && pages[end + 1] === pages[end]! + 1) end += 1;
    out.push(end === i ? `${pages[i]}` : `${pages[i]}-${pages[end]}`);
    i = end + 1;
  }
  return out.join(separator);
}
