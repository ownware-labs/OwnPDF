import type { TextBlock } from '../../core/edit/blocks.ts';
import { gapFor, lineToMeasure } from '../../core/edit/gap.ts';
import { plainEdit } from '../../core/edit/options.ts';
import { blockFont } from '../../shell/blockStyle.ts';

const known = new WeakMap<TextBlock, number>();
let pen: CanvasRenderingContext2D | null = null;

/** The space after each letter that makes a font of the screen as wide as the font of the document, as a share of the letter size. */
export function letterGap(block: TextBlock): number {
  const before = known.get(block);
  if (before !== undefined) return before;
  pen ??= document.createElement('canvas').getContext('2d');
  const line = lineToMeasure(block);
  const { fontFamily, fontWeight, fontStyle } = blockFont(plainEdit(1, block));
  if (pen) pen.font = `${fontStyle} ${fontWeight} 100px ${fontFamily}`;
  const gap = pen ? gapFor(line, block.size, pen.measureText(line.text).width / 100) : 0;
  known.set(block, gap);
  return gap;
}
