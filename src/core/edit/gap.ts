import { textOfLine, type TextBlock } from './blocks.ts';

/** Makes a font of the screen as wide as the font of the document. */

export interface MeasuredLine { text: string; x: number; right: number }

/** The line that says most about the width of the font. */
export function lineToMeasure(block: TextBlock): MeasuredLine {
  // The spaces of a full line can be wider than normal. The last line is never full.
  const lines = (block.justified ? block.lines.slice(-1) : block.lines).map((line) => ({ x: line.x, right: line.right, text: textOfLine(line) }));
  return lines.reduce((best, line) => (line.text.length > best.text.length ? line : best));
}

/** The space to add after each letter, as a share of the letter size. "width" is the width of the text in the font of the screen, for a size of 1. */
export function gapFor({ text, x, right }: MeasuredLine, size: number, width: number): number {
  if (text.length < 2) return 0;
  return Math.min(Math.max(((right - x) / size - width) / text.length, -0.15), 0.3);
}
