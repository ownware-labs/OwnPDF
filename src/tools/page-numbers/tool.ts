import { Problem } from '../../core/errors.ts';
import { FONT_NAMES, fitText, type FontName, type NewMark } from '../../core/marks.ts';
import { SPOTS, mirror, placeAt, type Spot } from '../../core/placing.ts';
import { pagesInRange, previewOf, stampEach } from '../../core/stamp.ts';
import type { ToolLogic } from '../../core/tool.ts';
import type { Doc } from '../../core/types.ts';

export type Margin = 'small' | 'medium' | 'large';
export interface NumberOptions {
  spot: Spot; facing: boolean; margin: Margin;
  /** {n} is the number of the page, and {p} is the last number. */
  format: string;
  first: number; range: string; font: FontName; bold: boolean; size: number; color: string;
}

const MARGINS: Record<Margin, number> = { small: 16, medium: 30, large: 52 };

export function numberMarks(doc: Doc, options: NumberOptions): NewMark[] {
  const { format, first, range, size } = options;
  if (!format.trim()) throw new Problem('write-text');
  if (!Number.isInteger(first) || first < 1 || !(size > 0)) throw new Problem('bad-number');
  const pages = pagesInRange(range, doc.pages.length);
  return pages.map((page, i) => {
    const text = format.replaceAll('{n}', String(first + i)).replaceAll('{p}', String(first + pages.length - 1));
    const mark = fitText({ kind: 'text' as const, page, text, font: options.font, bold: options.bold, size, color: options.color, opacity: 1, angle: 0, align: 'left' as const, x: 0, y: 0, width: 0, height: 0 });
    const spot = options.facing && page % 2 === 0 ? mirror(options.spot) : options.spot;
    const align = spot.endsWith('l') ? 'left' : spot.endsWith('r') ? 'right' : 'center';
    return { ...mark, ...placeAt(spot, mark, 0, doc.pages[page - 1]!, MARGINS[options.margin]), align };
  });
}

export const pageNumbers: ToolLogic<NumberOptions> = {
  manifest: {
    id: 'page-numbers', category: 'edit', order: 6, accepts: ['pdf'], maxFiles: null, views: ['pages', 'files'], pageMode: 'show', writesFile: true, nameable: true,
    step: { makes: 'pdf', choices: { spot: SPOTS, margin: ['small', 'medium', 'large'], font: FONT_NAMES } },
  },
  defaults: { spot: 'bc', facing: false, margin: 'medium', format: '{n}', first: 1, range: '', font: 'sans', bold: false, size: 11, color: '#14261f' },
  preview: (docs, options) => previewOf(docs, (doc) => numberMarks(doc, options)),
  plan: (input) => stampEach(input, false, (doc) => numberMarks(doc, input.options)),
};
