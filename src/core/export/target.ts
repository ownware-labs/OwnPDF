import type { ProblemCode } from '../errors.ts';
import type { PageText } from '../layout/page.ts';
import type { SheetMode, SheetNames } from './xlsx.ts';

/** What a "PDF to ..." tool writes. "withoutEdges" leaves out headers and footers that come back on each page. */
export type ExportTarget =
  | { format: 'txt'; layout: 'flow' | 'places'; withoutEdges: boolean }
  | { format: 'md'; withoutEdges: boolean }
  | { format: 'docx'; pageBreaks: boolean; withoutEdges: boolean }
  | { format: 'xlsx'; sheets: SheetMode; names: SheetNames }
  | { format: 'pptx' };
export type ExportFormat = ExportTarget['format'];

/** Text that nobody can see lies over a scan. A slide shows the scan itself, so it would show the words twice. */
export const usedPages = (pages: PageText[], format: ExportFormat): PageText[] =>
  (format === 'pptx' ? pages.map((page) => ({ ...page, letters: page.letters.filter((letter) => !letter.style.hidden) })) : pages);

/** What the user must know about the text in this file. "stop": there is nothing to write. */
export function missingText(pages: PageText[], format: ExportFormat): { code: ProblemCode; stop: boolean } | null {
  const hasText = (page: PageText) => page.letters.some((letter) => letter.text.trim() !== '');
  const scans = pages.filter((page) => !hasText(page) && page.pictures.length > 0);
  if (format === 'pptx') return scans.length ? { code: 'slides-pictures', stop: false } : null;
  if (!pages.some(hasText)) return { code: 'no-text', stop: true };
  return scans.length ? { code: 'some-no-text', stop: false } : null;
}
