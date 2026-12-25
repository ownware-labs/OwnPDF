import type { Box } from '../geometry.ts';
import type { Mark, PlaceMark, Signature } from '../marks.ts';
import { fitLines, fitSignature } from '../sign/seal.ts';
import type { PlaceStamp } from '../types.ts';
import type { RequestPlace } from './request.ts';

/** Draws the places of a request, and what people put into them. */

const INK = '#14261f';
const PAD = 3;

const inside = ({ x, y, width, height }: Box, pad: number): Box => ({ x: x + pad, y: y + pad, width: Math.max(1, width - 2 * pad), height: Math.max(1, height - 2 * pad) });
const corners = { from: [0, 0], to: [1, 1] } as const;

/** A tinted box with a frame. The text says what belongs here, and who writes it. */
export function placeLook(place: Pick<PlaceMark, 'x' | 'y' | 'width' | 'height' | 'color' | 'text' | 'want'>): Mark[] {
  const { color, text, want } = place;
  const shape = { kind: 'shape', shape: 'rect', page: 1, color, ...corners } as const;
  return [
    { ...shape, ...inside(place, 0), id: 'tint', line: 0, fill: color, opacity: 0.14 },
    { ...shape, ...inside(place, 0.5), id: 'frame', line: 1, fill: null, opacity: 1 },
    // A check box is too small for words.
    ...(want === 'check' ? [] : fitLines([text], inside(place, PAD))),
  ];
}

export const stampOf = ({ id, page, x, y, width, height, kind }: RequestPlace, color: string, text: string): PlaceStamp =>
  ({ id, page, x, y, width, height, text, marks: placeLook({ x: 0, y: 0, width, height, color, text, want: kind }) });

/** A signature, a text, or the state of a check box. */
export type Answer = Signature | string | boolean;

/** What the page gets at a place. */
export function answerMarks({ id, page, kind, ...box }: RequestPlace, answer: Answer | null): Mark[] {
  const own = (marks: Mark[]): Mark[] => marks.map((mark, i) => ({ ...mark, id: `${id} ${i}`, page }));
  if (answer === null || answer === false || answer === '') return [];
  if (typeof answer === 'string') return own(fitLines(answer.split('\n'), inside(box, PAD)));
  if (typeof answer === 'object') return own([fitSignature(answer, inside(box, 2))]);
  const side = Math.min(box.width, box.height) * 0.8;
  return kind === 'check' ? own([{ kind: 'shape', shape: 'check', id, page, x: box.x + (box.width - side) / 2, y: box.y + (box.height - side) / 2, width: side, height: side, color: INK, line: Math.max(1, side / 8), fill: null, opacity: 1, ...corners }]) : [];
}
