import type { Box, PageFacts } from './geometry.ts';
import { LETTER_WIDTHS } from './letterWidths.ts';

/** Everything that a user can put on a page. Positions are PDF points on the page as it is seen, from its upper left corner. */

export const FONT_NAMES = ['sans', 'serif', 'mono', 'hand', 'script', 'brush'] as const;
export type FontName = (typeof FONT_NAMES)[number];
export type ShapeName = 'rect' | 'ellipse' | 'line' | 'arrow' | 'check' | 'cross' | 'highlight' | 'area';
export type FieldName = 'text' | 'check' | 'radio' | 'choice';
/** What somebody puts into a place of a signature request. */
export const PLACE_KINDS = ['signature', 'initials', 'name', 'date', 'text', 'check'] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];
export type Align = 'left' | 'center' | 'right';
/** A place inside the box of a mark: 0,0 is its upper left corner and 1,1 its lower right corner. */
export type Unit = readonly [number, number];

interface Place extends Box { id: string; page: number }

export interface TextMark extends Place {
  kind: 'text'; text: string; font: FontName; bold: boolean; italic?: boolean; size: number; color: string; opacity: number;
  /** Degrees, counter-clockwise, around the middle of the box. */
  angle: number;
  align: Align;
}
/** A picture that the user chose. "asset" names its file for the job, and "src" shows it on the screen. */
export interface Picture { asset: string; src: string; width: number; height: number }
/** A signature as somebody drew, typed or photographed it. */
export type Signature =
  | { kind: 'ink'; strokes: Unit[][]; width: number; height: number; color: string }
  | { kind: 'text'; text: string; font: FontName; color: string }
  | { kind: 'picture'; picture: Picture };
/** "asset" names a picture that the job gets as a file. "src" shows it on the screen. */
export interface PictureMark extends Place { kind: 'picture'; asset: string; src: string; opacity: number; angle: number; multiply: boolean }
export interface ShapeMark extends Place { kind: 'shape'; shape: ShapeName; color: string; line: number; fill: string | null; opacity: number; from: Unit; to: Unit }
export interface InkMark extends Place { kind: 'ink'; strokes: Unit[][]; color: string; line: number; opacity: number }
export interface NoteMark extends Place { kind: 'note'; text: string; color: string }
export interface FieldMark extends Place { kind: 'field'; field: FieldName; name: string; options: string[]; multiline: boolean; required: boolean }
/** A place for one person. "color" and "text" show whose it is, and come from the list of people. */
export interface PlaceMark extends Place { kind: 'place'; want: PlaceKind; person: string; label: string; required: boolean; color: string; text: string }
export type Mark = TextMark | PictureMark | ShapeMark | InkMark | NoteMark | FieldMark | PlaceMark;
export type NewMark = Mark extends infer M ? (M extends Mark ? Omit<M, 'id'> : never) : never;
type Rest<M> = Omit<M, 'kind' | 'id'>;
export type MarkPatch = Partial<Rest<TextMark> & Rest<PictureMark> & Rest<ShapeMark> & Rest<InkMark> & Rest<FieldMark> & Rest<PlaceMark>>;

/** The height of a text line, and the place of its base line, as a share of the letter size. */
export const LINE_HEIGHT = 1.2;
export const BASELINE = 0.95;
export const NOTE_SIZE = 22;
const SMALLEST = 4;

/** The other fonts for reading, as a share of Helvetica. */
const SERIF = 0.92;
/** For a letter that is not in the table, such as "é". */
const USUAL = 'n'.charCodeAt(0) - 32;

/** Close to the real width, and exact for plain letters in most fonts. The screen uses it for frames, never for the letters. */
export function textWidth({ text, font, bold, size }: Pick<TextMark, 'text' | 'font' | 'bold' | 'size'>): number {
  const line = (letters: string) => Array.from(letters).reduce((sum, letter) => {
    const code = letter.codePointAt(0)!;
    if (code >= 0x2e80) return sum + 1000;
    if (font === 'mono') return sum + 600;
    const widths = LETTER_WIDTHS[font === 'serif' ? 'sans' : font];
    // The handwriting fonts have one weight.
    const share = (font === 'serif' ? SERIF : 1) * (bold && (font === 'sans' || font === 'serif') ? 1.06 : 1);
    return sum + (widths[code - 32] ?? widths[USUAL]!) * share;
  }, 0);
  return (Math.max(...text.split('\n').map(line)) * size) / 1000;
}

export const textHeight = ({ text, size }: Pick<TextMark, 'text' | 'size'>): number => text.split('\n').length * LINE_HEIGHT * size;

/** Gives a text mark the box of its text. The upper left corner stays, so the text does not jump while the user types. */
export const fitText = <T extends TextMark | Omit<TextMark, 'id'>>(mark: T): T => ({ ...mark, width: Math.max(textWidth(mark), mark.size / 2), height: textHeight(mark) });
const settle = <M extends Mark | NewMark>(mark: M): M => (mark.kind === 'text' ? { ...mark, ...fitText(mark as TextMark) } : mark);

const between = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), Math.max(low, high));

/** Moves a box, but keeps it on the page. */
export function moveBox<B extends Box>(box: B, dx: number, dy: number, page: PageFacts): B {
  return { ...box, x: between(box.x + dx, 0, page.width - box.width), y: between(box.y + dy, 0, page.height - box.height) };
}

const keepsShape = (mark: Mark): boolean => mark.kind === 'picture' || mark.kind === 'ink' || mark.kind === 'text' || (mark.kind === 'shape' && (mark.shape === 'check' || mark.shape === 'cross'));

/** Gives a mark a new size. The upper left corner stays. Text gets larger letters. A note has one size. */
export function resizeMark(mark: Mark, width: number, height: number, page: PageFacts): Mark {
  if (mark.kind === 'note') return mark;
  const free = mark.kind === 'shape' && (mark.shape === 'line' || mark.shape === 'arrow');
  const least = free ? 0 : SMALLEST;
  const limit = { width: page.width - mark.x, height: page.height - mark.y };
  if (!keepsShape(mark)) return { ...mark, width: between(width, least, limit.width), height: between(height, least, limit.height) };
  // A straight pen line has no width or no height. Then only the other side counts.
  const sides = [[width, mark.width, limit.width], [height, mark.height, limit.height]].filter(([, old]) => old! > 0) as [number, number, number][];
  if (!sides.length) return mark;
  const wanted = Math.max(...sides.map(([next, old]) => Math.max(next, SMALLEST) / old));
  const scale = Math.min(wanted, ...sides.map(([, old, most]) => most / old));
  if (mark.kind === 'text') return fitText({ ...mark, size: Math.max(SMALLEST, Math.round(mark.size * scale * 2) / 2) });
  return { ...mark, width: mark.width * scale, height: mark.height * scale };
}

/** The box around points, and the points as shares of that box. */
export function boxAround(strokes: Unit[][]): Box & { strokes: Unit[][] } {
  const all = strokes.flat();
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - x, Math.max(...ys) - y];
  const share = (value: number, start: number, size: number) => (size ? (value - start) / size : 0);
  return { x, y, width, height, strokes: strokes.map((stroke) => stroke.map(([px, py]): Unit => [share(px, x, width), share(py, y, height)])) };
}

/** Leaves out points that are very near to the last one. A slow hand gives many of them. */
export function thinOut(stroke: Unit[], distance: number): Unit[] {
  const out: Unit[] = [];
  for (const [i, point] of stroke.entries()) {
    const last = out[out.length - 1];
    if (!last || i === stroke.length - 1 || Math.hypot(point[0] - last[0], point[1] - last[1]) >= distance) out.push(point);
  }
  return out;
}

/** The marks of one file, with the steps to go back and forward. */
export interface Drawing {
  marks: Mark[];
  selected: string | null;
  past: Mark[][];
  future: Mark[][];
  nextId: number;
  /** Names the last change. The next change with the same name is part of the same step. */
  step: string | null;
}

export const emptyDrawing: Drawing = { marks: [], selected: null, past: [], future: [], nextId: 1, step: null };
const MAX_STEPS = 100;

function commit(drawing: Drawing, marks: Mark[], step: string | null, selected = drawing.selected): Drawing {
  const same = step !== null && step === drawing.step;
  return { ...drawing, marks, selected, step, future: [], past: same ? drawing.past : [...drawing.past, drawing.marks].slice(-MAX_STEPS) };
}

export const selectedMark = (drawing: Drawing): Mark | null => drawing.marks.find((mark) => mark.id === drawing.selected) ?? null;
export const selectMark = (drawing: Drawing, id: string | null): Drawing => ({ ...drawing, selected: id, step: null });

export function addMarks(drawing: Drawing, added: NewMark[]): Drawing {
  const marks = added.map((mark, i) => settle({ ...mark, id: `m${drawing.nextId + i}` } as Mark));
  const next = commit(drawing, [...drawing.marks, ...marks], null, marks[marks.length - 1]?.id ?? null);
  return { ...next, nextId: drawing.nextId + marks.length };
}

/** With a step name, changes that follow each other, such as typed letters, are undone together. */
export function changeMark(drawing: Drawing, id: string, patch: MarkPatch, step: string | null = null): Drawing {
  const marks = drawing.marks.map((mark) => (mark.id === id ? settle({ ...mark, ...patch } as Mark) : mark));
  return commit(drawing, marks, step && `${step} ${id}`);
}

export const replaceMark = (drawing: Drawing, next: Mark): Drawing => commit(drawing, drawing.marks.map((mark) => (mark.id === next.id ? next : mark)), null);
export const removeMark = (drawing: Drawing, id: string): Drawing => commit(drawing, drawing.marks.filter((mark) => mark.id !== id), null, null);

/** Puts a copy next to the mark. */
export function copyMark(drawing: Drawing, id: string, page: PageFacts): Drawing {
  const mark = drawing.marks.find((entry) => entry.id === id);
  return mark ? addMarks(drawing, [moveBox(mark, 12, 12, page)]) : drawing;
}

/** Puts a copy on every other page, at the same place. */
export function copyToPages(drawing: Drawing, id: string, pages: PageFacts[]): Drawing {
  const mark = drawing.marks.find((entry) => entry.id === id);
  if (!mark) return drawing;
  const copies = pages.flatMap((page, i) => (i + 1 === mark.page ? [] : [{ ...moveBox(mark, 0, 0, page), page: i + 1 }]));
  return { ...addMarks(drawing, copies), selected: id };
}

export function undo(drawing: Drawing): Drawing {
  const marks = drawing.past[drawing.past.length - 1];
  return marks ? { ...drawing, marks, past: drawing.past.slice(0, -1), future: [drawing.marks, ...drawing.future], selected: null, step: null } : drawing;
}

export function redo(drawing: Drawing): Drawing {
  const [marks, ...future] = drawing.future;
  return marks ? { ...drawing, marks, future, past: [...drawing.past, drawing.marks], selected: null, step: null } : drawing;
}

/** A text that is still empty is not part of the work. */
export const isEmpty = (mark: Mark): boolean => (mark.kind === 'text' || mark.kind === 'note') && !mark.text.trim();
export const usedMarks = (drawing: Drawing): Mark[] => drawing.marks.filter((mark) => !isEmpty(mark));
