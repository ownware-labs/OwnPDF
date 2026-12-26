import { Problem } from './errors.ts';
import {
  NOTE_SIZE, addMarks, boxAround, changeMark, emptyDrawing, isEmpty, moveBox, removeMark, selectMark, selectedMark, thinOut, usedMarks,
  type Drawing, type FieldName, type Mark, type MarkPatch, type NewMark, type Picture, type PlaceKind, type ShapeName, type Signature, type Unit,
} from './marks.ts';
import { isPress } from './pointing.ts';
import type { MarkTool, PlanInput } from './tool.ts';
import { pdfName } from './tool.ts';
import type { Box, PageFacts, Plan } from './types.ts';

/** The state of the editor, and what each of its tools puts on a page. */

/** Marks of one group share their settings. A new mark takes the last settings of its group. */
export type Group = 'text' | 'shape' | 'highlight' | 'ink' | 'picture' | 'note' | 'field' | 'place';

export interface EditState {
  page: number;
  /** The tool that the next click on the page uses. */
  armed: MarkTool | null;
  /** The text mark that the user types in. */
  typing: string | null;
  drawing: Drawing;
  styles: Record<Group, MarkPatch>;
}

/** The usual color of a pen. */
export const INK = '#1b3a8f';
export const newEditState = (armed: MarkTool | null = null): EditState => ({
  page: 1, armed, typing: null, drawing: emptyDrawing,
  styles: {
    text: { font: 'sans', bold: false, size: 14, color: '#14261f', opacity: 1, angle: 0, align: 'left' },
    shape: { color: '#b3261e', line: 2, fill: null, opacity: 1 },
    highlight: { color: '#ffe14d', line: 0, fill: null, opacity: 1 },
    ink: { color: INK, line: 2, opacity: 1 },
    picture: { opacity: 1, angle: 0, multiply: false },
    note: { color: '#ffc31f' },
    field: { multiline: false, required: false },
    place: { person: 'p1' },
  },
});

export const groupOf = (mark: Mark | NewMark): Group => (mark.kind === 'shape' && mark.shape === 'highlight' ? 'highlight' : mark.kind);

const TOOL_GROUP: Partial<Record<MarkTool, Group>> = {
  text: 'text', date: 'text', highlight: 'highlight', draw: 'ink', note: 'note', 'field-text': 'field', 'field-check': 'field', 'field-radio': 'field', 'field-choice': 'field',
  'place-signature': 'place', 'place-initials': 'place', 'place-name': 'place', 'place-date': 'place', 'place-text': 'place', 'place-check': 'place',
  rect: 'shape', ellipse: 'shape', line: 'shape', arrow: 'shape', check: 'shape', cross: 'shape',
};
export const toolGroup = (tool: MarkTool): Group | null => TOOL_GROUP[tool] ?? null;

const FIELD_SIZE: Record<FieldName, PageFacts> = { text: { width: 180, height: 22 }, check: { width: 15, height: 15 }, radio: { width: 120, height: 40 }, choice: { width: 150, height: 22 } };
const PLACE_SIZE: Record<PlaceKind, PageFacts> = {
  signature: { width: 170, height: 46 }, initials: { width: 70, height: 32 }, name: { width: 160, height: 22 }, date: { width: 110, height: 22 }, text: { width: 180, height: 22 }, check: { width: 16, height: 16 },
};
const SHAPE_SIZE: Record<ShapeName, PageFacts> = {
  rect: { width: 120, height: 70 }, ellipse: { width: 120, height: 70 }, line: { width: 120, height: 0 }, arrow: { width: 120, height: 0 }, check: { width: 18, height: 18 }, cross: { width: 16, height: 16 }, highlight: { width: 150, height: 16 }, area: { width: 120, height: 20 },
};

const fieldNames = (drawing: Drawing): Set<string> => new Set(drawing.marks.flatMap((mark) => (mark.kind === 'field' ? [mark.name] : [])));
function freeName(taken: ReadonlySet<string>, base: string): string {
  for (let i = 1; ; i += 1) if (!taken.has(`${base} ${i}`)) return `${base} ${i}`;
}

export interface PlaceWords { today: string; fields: Record<FieldName, string>; option: string }

/** A place to empty. The user still sees what is below it. */
export const areaMark = (page: number, { x, y, width, height }: Box): NewMark => ({ page, x, y, width, height, kind: 'shape', shape: 'area', color: '#14261f', line: 1, fill: '#14261f', opacity: 0.5, from: [0, 0], to: [1, 1] });

/** The mark that a tool makes for a drag from one point to another. A click is a drag with no length. Null: too small, or not a tool that draws. */
export function drawnMark(state: EditState, page: PageFacts, points: Unit[], words: PlaceWords): NewMark | null {
  const { armed, styles, drawing } = state;
  const [from, to] = [points[0], points[points.length - 1]];
  if (!armed || !from || !to) return null;
  const isClick = isPress(from, to);
  const box: Box = { x: Math.min(from[0], to[0]), y: Math.min(from[1], to[1]), width: Math.abs(to[0] - from[0]), height: Math.abs(to[1] - from[1]) };
  const sized = (size: PageFacts): Box => (isClick ? moveBox({ x: from[0] - size.width / 2, y: from[1] - size.height / 2, ...size }, 0, 0, page) : box);
  const make = (group: Group, place: Box, rest: object): NewMark => ({ ...styles[group], ...rest, ...place, page: state.page }) as NewMark;
  switch (armed) {
    case 'text': case 'date': {
      const size = styles.text.size ?? 14;
      return make('text', { x: from[0], y: Math.max(0, from[1] - size * 0.6), width: 0, height: 0 }, { kind: 'text', text: armed === 'date' ? words.today : '' });
    }
    case 'note': return make('note', moveBox({ x: from[0], y: from[1], width: NOTE_SIZE, height: NOTE_SIZE }, 0, 0, page), { kind: 'note', text: '' });
    case 'draw': {
      const { strokes, ...place } = boxAround([thinOut(points, 1.5)]);
      return make('ink', place, { kind: 'ink', strokes });
    }
    case 'line': case 'arrow': {
      const ends: [Unit, Unit] = isClick ? [[0, 0], [1, 0]] : [[from[0] <= to[0] ? 0 : 1, from[1] <= to[1] ? 0 : 1], [from[0] <= to[0] ? 1 : 0, from[1] <= to[1] ? 1 : 0]];
      return make('shape', sized(SHAPE_SIZE[armed]), { kind: 'shape', shape: armed, from: ends[0], to: ends[1] });
    }
    case 'check': case 'cross': {
      const side = Math.max(box.width, box.height);
      const place = isClick ? sized(SHAPE_SIZE[armed]) : moveBox({ ...box, width: side, height: side }, 0, 0, page);
      return make('shape', place, { kind: 'shape', shape: armed, from: [0, 0], to: [1, 1] });
    }
    case 'area': return areaMark(state.page, sized(SHAPE_SIZE.area));
    case 'rect': case 'ellipse': case 'highlight':
      return make(armed === 'highlight' ? 'highlight' : 'shape', sized(SHAPE_SIZE[armed]), { kind: 'shape', shape: armed, from: [0, 0], to: [1, 1] });
    case 'field-text': case 'field-check': case 'field-radio': case 'field-choice': {
      const field = armed.slice(6) as FieldName;
      const place = sized(FIELD_SIZE[field]);
      const options = field === 'radio' || field === 'choice' ? [`${words.option} 1`, `${words.option} 2`] : [];
      return make('field', { ...place, width: Math.max(place.width, 8), height: Math.max(place.height, 8) }, { kind: 'field', field, name: freeName(fieldNames(drawing), words.fields[field]), options, multiline: field === 'text' && place.height > 40 });
    }
    case 'place-signature': case 'place-initials': case 'place-name': case 'place-date': case 'place-text': case 'place-check': {
      const want = armed.slice(6) as PlaceKind;
      const place = sized(PLACE_SIZE[want]);
      const least = PLACE_SIZE.check.height;
      return make('place', moveBox({ ...place, width: Math.max(place.width, least), height: Math.max(place.height, least) }, 0, 0, page), { kind: 'place', want, label: '', required: want !== 'check', color: INK, text: '' });
    }
    default: return null;
  }
}

/** Tools that stay ready after they made a mark. */
const REPEATS = new Set<MarkTool>(['draw', 'highlight', 'check', 'cross', 'field-check', 'words', 'area']);

/** Adds what was drawn. A new text opens for typing. */
export function placeMark(state: EditState, ...marks: NewMark[]): EditState {
  const mark = marks.at(-1);
  if (!mark) return state;
  const drawing = addMarks(state.drawing, marks);
  const stays = state.armed !== null && REPEATS.has(state.armed);
  return { ...state, drawing: stays ? selectMark(drawing, null) : drawing, armed: stays ? state.armed : null, typing: mark.kind === 'text' && !mark.text ? drawing.selected : null };
}

export const signatureWidth = (kind: 'signature' | 'initials'): number => PLACE_SIZE[kind].width;

/** Puts a picture or a signature on the open page, below the middle, where most people sign. */
export function placeSignature(state: EditState, page: PageFacts, signature: Signature, width: number): EditState {
  const base = { page: state.page, x: 0, y: 0, width: 0, height: 0, opacity: 1, angle: 0 };
  const fit = (size: PageFacts): PageFacts => {
    const scale = Math.min(...[width / size.width, (page.height * 0.6) / size.height, (page.width * 0.9) / size.width].filter(Number.isFinite), size.width || size.height ? Infinity : 1);
    return { width: size.width * scale, height: size.height * scale };
  };
  const mark = ((): NewMark => {
    switch (signature.kind) {
      case 'text': return { ...base, kind: 'text', text: signature.text, font: signature.font, bold: false, size: 34, color: signature.color, align: 'left' };
      case 'ink': return { ...base, ...fit(signature), kind: 'ink', strokes: signature.strokes, color: signature.color, line: 2 };
      case 'picture': return { ...base, ...fit(signature.picture), kind: 'picture', asset: signature.picture.asset, src: signature.picture.src, multiply: true };
    }
  })();
  const next = placeMark({ ...state, armed: null }, mark);
  const placed = selectedMark(next.drawing)!;
  const at = moveBox(placed, (page.width - placed.width) / 2, page.height * 0.7 - placed.height / 2, page);
  return { ...next, typing: null, drawing: { ...next.drawing, marks: next.drawing.marks.map((entry) => (entry.id === at.id ? at : entry)) } };
}

export function placePicture(state: EditState, page: PageFacts, picture: Picture): EditState {
  const next = placeSignature(state, page, { kind: 'picture', picture }, Math.min(picture.width * 0.75, page.width * 0.5));
  const placed = selectedMark(next.drawing)!;
  const middle = moveBox(placed, 0, (page.height - placed.height) / 2 - placed.y, page);
  return { ...next, drawing: { ...next.drawing, marks: next.drawing.marks.map((entry) => (entry.id === middle.id && middle.kind === 'picture' ? { ...middle, multiply: false } : entry)) } };
}

/** Text, names and answers belong to one mark. The other settings are kept for the next mark of the group. */
const OWN = new Set(['text', 'name', 'options', 'asset', 'src', 'label']);

/** A larger line or letter covers the whole page. */
const [WIDEST_LINE, LARGEST_LETTER] = [60, 400];
/** Null: with this change nobody could see the mark, as while a number field is empty. */
function inLimits(patch: MarkPatch): MarkPatch | null {
  const { line, size } = patch;
  if ((line !== undefined && !(line > 0)) || (size !== undefined && !(size >= 1))) return null;
  return { ...patch, ...(line !== undefined && { line: Math.min(line, WIDEST_LINE) }), ...(size !== undefined && { size: Math.min(size, LARGEST_LETTER) }) };
}

/** Changes the selected mark, or the settings of the tool that is ready. */
export function changeSettings(state: EditState, wanted: MarkPatch): EditState {
  const patch = inLimits(wanted);
  const mark = selectedMark(state.drawing);
  const group = mark ? groupOf(mark) : state.armed && toolGroup(state.armed);
  if (!group || !patch) return state;
  const kept = Object.fromEntries(Object.entries(patch).filter(([name]) => !OWN.has(name)));
  const styles = { ...state.styles, [group]: { ...state.styles[group], ...kept } };
  return { ...state, styles, drawing: mark ? changeMark(state.drawing, mark.id, patch, Object.keys(patch).join()) : state.drawing };
}

/** Ends typing. A text without letters goes away. */
export function stopTyping(state: EditState): EditState {
  const mark = state.drawing.marks.find((entry) => entry.id === state.typing);
  if (!mark) return { ...state, typing: null };
  return { ...state, typing: null, drawing: isEmpty(mark) ? removeMark(state.drawing, mark.id) : state.drawing };
}

/** Field names must be different, and a dot has a meaning in a PDF form. */
function readyMarks(marks: Mark[]): Mark[] {
  const taken = new Set<string>();
  return marks.map((mark) => {
    if (mark.kind !== 'field') return mark;
    const options = [...new Set(mark.options.map((option) => option.trim()).filter(Boolean))];
    if ((mark.field === 'radio' || mark.field === 'choice') && options.length < 2) throw new Problem('field-options');
    const wanted = mark.name.replaceAll('.', ' ').trim() || 'Field';
    const name = taken.has(wanted) ? freeName(taken, wanted) : wanted;
    taken.add(name);
    return { ...mark, name, options };
  });
}

/** One new file with all marks of the editor. */
export function planEdit(input: PlanInput<EditState>): Plan {
  const marks = readyMarks(usedMarks(input.options.drawing));
  if (!marks.length) throw new Problem('nothing-added');
  return { kind: 'stamp', archive: '', outputs: [{ fileId: input.docs[0]!.id, name: pdfName(input), marks, under: false }] };
}
