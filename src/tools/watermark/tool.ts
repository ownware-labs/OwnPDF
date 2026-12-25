import { Problem } from '../../core/errors.ts';
import { FONT_NAMES, fitText, type FontName, type NewMark, type Picture } from '../../core/marks.ts';
import { SPOTS, placeAt, type Spot } from '../../core/placing.ts';
import { pagesInRange, previewOf, stampEach } from '../../core/stamp.ts';
import type { ToolLogic } from '../../core/tool.ts';
import type { Doc, PageFacts } from '../../core/types.ts';

export interface WatermarkOptions {
  kind: 'text' | 'picture'; text: string; font: FontName; bold: boolean; size: number; color: string;
  picture: Picture | null;
  /** Width of the picture as a percentage of the page width. */
  share: number;
  spot: Spot; everywhere: boolean; strength: number; angle: number; range: string; under: boolean;
}

const MARGIN = 24;

export function watermarkMarks(doc: Doc, options: WatermarkOptions): NewMark[] {
  const { kind, text, picture, angle, everywhere, spot, share } = options;
  if (kind === 'text' && !text.trim()) throw new Problem('write-text');
  if (kind === 'picture' && !picture) throw new Problem('pick-picture');
  if (kind === 'text' && !(options.size > 0)) throw new Problem('bad-number');
  const opacity = options.strength / 100;
  const make = (page: number, facts: PageFacts): NewMark => {
    const place = { page, x: 0, y: 0, width: 0, height: 0 };
    if (kind === 'text') return fitText({ ...place, kind, text: text.trim(), font: options.font, bold: options.bold, size: options.size, color: options.color, opacity, angle, align: 'center' as const });
    const { asset, src, width, height } = picture!;
    const scale = Math.min((facts.width * share) / 100 / width, facts.height / height);
    return { ...place, kind: 'picture', asset, src, width: width * scale, height: height * scale, opacity, angle, multiply: false };
  };
  return pagesInRange(options.range, doc.pages.length).flatMap((page) => {
    const facts = doc.pages[page - 1]!;
    const mark = make(page, facts);
    return (everywhere ? SPOTS : [spot]).map((name) => ({ ...mark, ...placeAt(name, mark, angle, facts, MARGIN) }));
  });
}

export const watermark: ToolLogic<WatermarkOptions> = {
  manifest: {
    id: 'watermark', category: 'edit', order: 7, accepts: ['pdf'], maxFiles: null, views: ['pages', 'files'], pageMode: 'show', writesFile: true, nameable: true,
    step: { makes: 'pdf', choices: { kind: ['text', 'picture'], font: FONT_NAMES, spot: SPOTS } },
  },
  defaults: { kind: 'text', text: '', font: 'sans', bold: true, size: 60, color: '#b3261e', picture: null, share: 40, spot: 'mc', everywhere: false, strength: 25, angle: 45, range: '', under: false },
  preview: (docs, options) => previewOf(docs, (doc) => watermarkMarks(doc, options)),
  plan: (input) => stampEach(input, input.options.under, (doc) => watermarkMarks(doc, input.options)),
};
