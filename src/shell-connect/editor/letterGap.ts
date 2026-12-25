import type { TextBlock } from '../../core/edit/blocks.ts';
import { plainEdit } from '../../core/edit/options.ts';
import { blockFont } from '../../shell/blockStyle.ts';

const known = new WeakMap<TextBlock, number>();
let pen: CanvasRenderingContext2D | null = null;

/** The space after each letter that makes a font of the screen as wide as the font of the document, as a share of the letter size. */
export function letterGap(block: TextBlock): number {
  const before = known.get(block);
  if (before !== undefined) return before;
  pen ??= document.createElement('canvas').getContext('2d');
  // The spaces of a full line can be wider than normal. The last line is never full.
  const lines = (block.justified ? block.lines.slice(-1) : block.lines).map((line) => ({ ...line, text: line.pieces.map((piece) => piece.text).join('') }));
  const longest = lines.reduce((best, line) => (line.text.length > best.text.length ? line : best));
  const { fontFamily, fontWeight, fontStyle } = blockFont(plainEdit(1, block));
  let gap = 0;
  if (pen && longest.text.length > 1) {
    pen.font = `${fontStyle} ${fontWeight} 100px ${fontFamily}`;
    gap = ((longest.right - longest.x) / block.size - pen.measureText(longest.text).width / 100) / longest.text.length;
  }
  known.set(block, Math.min(Math.max(gap, -0.15), 0.3));
  return known.get(block)!;
}
