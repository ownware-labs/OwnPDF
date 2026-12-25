import { Problem, type ProblemCode } from '../errors.ts';
import { pdfName, type PlanInput } from '../tool.ts';
import type { JobPlan, PageFacts, Plan } from '../types.ts';
import type { BlockEdit, TextBlock } from './blocks.ts';

/** The state of the text editor: which texts of the document are changed, and how. */

export type EditPatch = Partial<Pick<BlockEdit, 'text' | 'size' | 'color' | 'font' | 'bold' | 'dx' | 'dy'>>;
/** What the last try with the changes of a page showed. */
export interface Said { page: number; code: ProblemCode; detail: string }

export interface TextEditOptions {
  page: number;
  /** The text that the user works on, and if the user types in it. */
  chosen: { page: number; block: TextBlock } | null;
  typing: boolean;
  edits: BlockEdit[];
  past: BlockEdit[][];
  future: BlockEdit[][];
  /** Names the last change. The next change with the same name is part of the same step. */
  step: string | null;
  said: Said[];
  /** The page that has no text to change. */
  blank: number | null;
}
export const newTextEditOptions = (): TextEditOptions => ({ page: 1, chosen: null, typing: false, edits: [], past: [], future: [], step: null, said: [], blank: null });

const MAX_STEPS = 100;
const [SMALLEST, LARGEST] = [1, 400];

export const plainEdit = (page: number, block: TextBlock): BlockEdit => ({ page, block, text: block.text, size: block.size, color: null, font: 'own', bold: block.bold, dx: 0, dy: 0 });
const isOf = (edit: BlockEdit, page: number, id: string): boolean => edit.page === page && edit.block.id === id;
export const editOf = (edits: BlockEdit[], page: number, block: TextBlock): BlockEdit => edits.find((edit) => isOf(edit, page, block.id)) ?? plainEdit(page, block);
export const isChanged = ({ block, text, size, color, font, dx, dy }: BlockEdit): boolean => text !== block.text || size !== block.size || color !== null || font !== 'own' || dx !== 0 || dy !== 0;
export const chosenEdit = ({ chosen, edits }: TextEditOptions): BlockEdit | null => chosen && editOf(edits, chosen.page, chosen.block);

/** Text from another program can have signs that no page shows. */
const tidy = (text: string): string => text.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\t\u00a0\u2028]/g, ' ').replace(/[^\n\P{Cc}]|[\u00ad\u200b\ufeff]/gu, '');
const between = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), Math.max(low, high));

/** One changed text with something more changed. It stays on the page. A size of 0 is an empty field, while the user types. */
export function patched(edit: BlockEdit, patch: EditPatch, page: PageFacts): BlockEdit {
  const { block } = edit;
  const next = { ...edit, ...patch };
  const size = Math.abs(next.size - block.size) < 0.05 ? block.size : between(next.size, 0, LARGEST);
  return { ...next, size, text: tidy(next.text), dx: between(next.dx, -block.x, page.width - block.right), dy: between(next.dy, -block.y, page.height - block.bottom) };
}

/** Works on another text, or on none. */
export const choose = (chosen: TextEditOptions['chosen'], typing = false): Partial<TextEditOptions> => ({ chosen, typing, step: null });

/** Changes the chosen text. */
export function changeBlock(options: TextEditOptions, patch: EditPatch, page: PageFacts): Partial<TextEditOptions> {
  const old = chosenEdit(options);
  if (!old) return {};
  const { block } = old;
  const next = patched(old, patch, page);
  const step = `${Object.keys(patch).join()} ${old.page} ${block.id}`;
  const edits = options.edits.some((edit) => isOf(edit, old.page, block.id)) ? options.edits.map((edit) => (isOf(edit, old.page, block.id) ? next : edit)) : [...options.edits, next];
  return { edits: edits.filter(isChanged), step, future: [], past: step === options.step ? options.past : [...options.past, options.edits].slice(-MAX_STEPS) };
}

/** Gives a text back as it was. */
export function resetBlock(options: TextEditOptions): Partial<TextEditOptions> {
  const { chosen, edits, past } = options;
  if (!chosen) return {};
  return { edits: edits.filter((edit) => !isOf(edit, chosen.page, chosen.block.id)), past: [...past, edits].slice(-MAX_STEPS), future: [], step: null, typing: false };
}

export function undoEdit({ edits, past, future }: TextEditOptions): Partial<TextEditOptions> {
  const before = past.at(-1);
  return before ? { edits: before, past: past.slice(0, -1), future: [edits, ...future], step: null, typing: false } : {};
}
export function redoEdit({ edits, past, future }: TextEditOptions): Partial<TextEditOptions> {
  const [next, ...rest] = future;
  return next ? { edits: next, past: [...past, edits], future: rest, step: null, typing: false } : {};
}

/** The changes as the work needs them. */
const ready = (edits: BlockEdit[]): BlockEdit[] => edits.filter(isChanged).map((edit) => (edit.size < SMALLEST ? { ...edit, size: SMALLEST } : edit));
export const editsOn = (edits: BlockEdit[], page: number): BlockEdit[] => ready(edits).filter((edit) => edit.page === page);

export function planTextEdit({ options: { edits, said }, ...input }: PlanInput<TextEditOptions>): Plan {
  const changed = ready(edits);
  if (!changed.length) throw new Problem('no-text-changed');
  const stuck = said.find(({ code, page }) => code === 'text-stuck' && editsOn(changed, page).length > 0);
  if (stuck) throw new Problem('text-stuck', stuck.detail);
  return { kind: 'edit-text', archive: '', outputs: [{ fileId: input.docs[0]!.id, name: pdfName(input), edits: changed, only: null }] };
}
/** The same work for one page, to show on the screen. */
export const planPreview = (fileId: string, page: number, edits: BlockEdit[]): JobPlan => ({ kind: 'edit-text', archive: '', outputs: [{ fileId, name: 'preview.pdf', edits: editsOn(edits, page), only: page }] });
