import type { CSSProperties } from 'react';
import type { BlockEdit } from '../core/edit/blocks.ts';
import { FONT_FAMILY } from './markFonts.ts';

/** Shows a text of the document nearly as the new file will have it, until its real picture is there. */

/** The top of the letters, as a share of their size, as in src/core/edit/flow.ts. */
const TOP = 0.8;
/** From the middle of a line to the place where its letters stand, as a share of their size. */
const STAND = 0.34;

export const blockFont = ({ block, font, bold }: BlockEdit): Required<Pick<CSSProperties, 'fontFamily' | 'fontWeight' | 'fontStyle'>> => ({
  fontFamily: FONT_FAMILY[font === 'own' ? block.like : font], fontWeight: (font === 'own' ? block.bold : bold) ? 700 : 400, fontStyle: block.italic ? 'italic' : 'normal',
});

/** Puts small texts above large ones, so that the pointer can reach each of them. The number is for "z-index". */
export function layersOf(edits: BlockEdit[]): Map<string, number> {
  const room = ({ block, size }: BlockEdit): number => (block.right - block.x) * (block.bottom - block.y) * (size / block.size) ** 2;
  return new Map([...edits].sort((a, b) => room(b) - room(a)).map(({ block }, i) => [block.id, i + 1]));
}

/** The place of a text that is as the document has it. */
export function blockPlace({ block }: BlockEdit, scale: number): CSSProperties {
  const { lines, x, right, step, size } = block;
  return { left: x * scale, top: (lines[0]!.base - step / 2 - STAND * size) * scale, width: (right - x) * scale, height: lines.length * step * scale };
}

/** "gap" is the space to add after each letter, as a share of the size. */
export function blockStyle(edit: BlockEdit, scale: number, gap: number): CSSProperties {
  const { block, size, color, dx, dy } = edit;
  const { lines, from, to, align } = block;
  const rest = lines.length > 1 ? Math.min(...lines.slice(1).map((line) => line.x)) : lines[0]!.x;
  const middle = (block.x + block.right) / 2;
  const half = Math.min(middle - from, to - middle);
  const [left, right] = align === 'left' ? [rest, to] : align === 'right' ? [from, block.right] : [middle - half, middle + half];
  const height = block.step / block.size;
  const top = lines[0]!.base - TOP * block.size + TOP * size - size * (height / 2 + STAND);
  return {
    ...blockFont(edit), left: (left + dx) * scale, top: (top + dy) * scale, ...(align === 'left' ? { width: 'fit-content', maxWidth: (right - left) * scale } : { width: (right - left) * scale }), fontSize: size * scale, lineHeight: height, letterSpacing: `${edit.font === 'own' ? gap : 0}em`,
    textIndent: align === 'left' ? (lines[0]!.x - rest) * scale : 0, textAlign: block.justified ? 'justify' : align, color: color ?? block.color,
  };
}
