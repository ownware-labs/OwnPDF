import { fileOrder } from './arrange.ts';
import { Problem, type ProblemCode } from './errors.ts';
import type { ExportTarget } from './export/target.ts';
import { FILE_KINDS, hasPages } from './fileKinds.ts';
import { baseName, uniqueNames, withExtension } from './fileNames.ts';
import type { Mark, PlaceKind, ShapeName } from './marks.ts';
import type { FileEntry, MatView } from './session.ts';
import type { Doc, FileKind, PageItem, PageRef, Plan } from './types.ts';

export const LANGS = ['en', 'ms', 'zh'] as const;
export type Lang = (typeof LANGS)[number];

export const CATEGORIES = ['organize', 'improve', 'to-pdf', 'from-pdf', 'edit', 'protect', 'repeat'] as const;
export type Category = (typeof CATEGORIES)[number];

export type MarkTool = 'text' | 'words' | 'picture' | ShapeName | 'draw' | 'note' | 'signature' | 'initials' | 'date' | 'field-text' | 'field-check' | 'field-radio' | 'field-choice' | `place-${PlaceKind}`;
export type Editor = { kind: 'marks'; tools: MarkTool[] } | { kind: 'text' } | { kind: 'redact' } | { kind: 'crop' } | { kind: 'form' } | { kind: 'compare' } | { kind: 'seal' } | { kind: 'ask' } | { kind: 'answer' };

/** How a tool works as a step of a workflow. */
export interface StepRule {
  /** The kind of file that comes out. */
  makes: FileKind;
  /** "first": it takes files that no other step makes. "last": a later step would undo its work. */
  only?: 'first' | 'last';
  /** Settings that are never stored, such as a password. The values stand for the real ones while nobody has entered them. */
  secrets?: Record<string, string>;
  /** Settings for a new step, where the usual ones need the pages on the mat. */
  start?: object;
  /** The values that a setting with a fixed list can have. A workflow file from somebody else is checked against them. */
  choices?: Record<string, readonly (string | number)[]>;
  /** Problems that mean "nothing to do here". The file then goes on to the next step as it is. */
  passes?: ProblemCode[];
}

export interface Manifest {
  id: string;
  category: Category;
  /** Place inside the category. */
  order: number;
  accepts: FileKind[];
  maxFiles: number | null;
  /** The tool needs this many files before it can start. Without it, one file is enough. */
  minFiles?: number;
  /** The first view is the one that opens. */
  views: MatView[];
  /** What a click on a page does. "order": only whole files move. */
  pageMode: 'arrange' | 'order' | 'turn' | 'pick' | 'cut' | 'show';
  /** The pages that the user selects go away. Without it, they are the ones to keep. */
  drops?: boolean;
  /** Opens one large page to work on, instead of the mat with all pages. */
  editor?: Editor;
  /** The options of an editor belong to one file. The next file takes over only these. */
  keeps?: string[];
  /** False only for the reader. */
  writesFile: boolean;
  /** The user can name the new file when there is only one. */
  nameable: boolean;
  /** The tool can take photos with the camera. */
  camera?: boolean;
  /** The tool takes damaged files. */
  mends?: boolean;
  /** The tool needs the Office pack, which the user loads once. */
  needsOffice?: boolean;
  /** Without it, the tool needs a person for each file and cannot be part of a workflow. */
  step?: StepRule;
}

/** The kinds of the open files. A file with a problem is most often a locked PDF, so it counts as one here. */
export const kindsOf = (files: Pick<FileEntry, 'facts'>[]): Set<FileKind> => new Set(files.map((file) => file.facts?.kind ?? 'pdf'));
/** A file that asks for signatures most likely came for that. */
export const canAnswer = ({ editor }: Manifest, docs: Doc[]): boolean => editor?.kind === 'answer' && docs.length === 1 && Boolean(docs[0]!.request);
export const canMend = ({ mends }: Manifest, problem: ProblemCode | null): boolean => Boolean(mends) && problem === 'needs-repair';

export interface Counts { files: number; pages: number; picked: number; outputs: number }

export interface ToolWords {
  name: string;
  /** Extra words for the search box. */
  keywords: string;
  /** What to do on the empty mat. */
  start: string;
  action: (counts: Counts) => string;
  done: string;
  /** Added to the name of the new file: "Contract merged.pdf". */
  suffix: string;
}

export interface PlanInput<O extends object> {
  docs: Doc[];
  items: PageItem[];
  options: O;
  outName: string | null;
  suffix: string;
  /** The language of the page, for names inside the new file. */
  lang: Lang;
}

export interface ToolLogic<O extends object> {
  manifest: Manifest;
  defaults: O;
  /** Returns the work to do. Throws a Problem when the user must do something first. */
  plan: (input: PlanInput<O>) => Plan;
  /** The name of the new file while there is no plan yet, when it is not the name of the first file and the suffix. */
  outputName?: (docs: Doc[], suffix: string, lang: Lang) => string | null;
  /** What the options mean for the pages on the mat. */
  marks?: (items: PageItem[], options: O) => PageMarks;
  /** What the tool will draw on each page, for the pictures on the mat. The key is the id of the page item. */
  preview?: (docs: Doc[], options: O) => ReadonlyMap<string, Mark[]>;
}

export interface PageMarks {
  /** Ids of the pages with a cut after them. */
  cuts: ReadonlySet<string>;
  /** Ids of the pages that no new file gets. */
  left: ReadonlySet<string>;
  /** The user can move the cuts by hand. */
  canCut: boolean;
}

export const defaultName = (docs: Pick<Doc, 'name'>[], suffix: string): string =>
  `${baseName(docs[0]?.name ?? 'document')} ${suffix}`.trim();

export const pdfName = (input: Pick<PlanInput<object>, 'outName' | 'docs' | 'suffix'>): string =>
  withExtension(input.outName?.trim() || defaultName(input.docs, input.suffix), 'pdf');

/** One new name for each file. The user can name the new file when there is only one. */
export function eachPdfName(input: Pick<PlanInput<object>, 'outName' | 'docs' | 'suffix'>): string[] {
  if (input.docs.length === 1) return [pdfName(input)];
  return uniqueNames(input.docs.map((doc) => withExtension(defaultName([doc], input.suffix), 'pdf')));
}

/** The new file gets the name of its PDF, with another extension. */
export function eachName({ docs, outName }: Pick<PlanInput<object>, 'outName' | 'docs'>, extension: string): string[] {
  if (docs.length === 1) return [withExtension(outName?.trim() || baseName(docs[0]!.name), extension)];
  return uniqueNames(docs.map((doc) => withExtension(baseName(doc.name), extension)));
}

/** The plan of a "PDF to ..." tool. */
export function planExport(input: Pick<PlanInput<object>, 'outName' | 'docs' | 'suffix'>, target: ExportTarget): Plan {
  const names = eachName(input, target.format);
  return { kind: 'export', target, archive: withExtension(defaultName(input.docs, input.suffix), 'zip'), outputs: input.docs.map((doc, i) => ({ fileId: doc.id, name: names[i]! })) };
}

export const toRef = (item: PageItem): PageRef => ({ fileId: item.fileId, page: item.page, turn: item.turn });

export type PlanState = { plan: Plan; problem: null } | { plan: null; problem: Problem };

/** Checks what every tool needs, then asks the tool for its plan. */
export function makePlan<O extends object>(tool: ToolLogic<O>, files: FileEntry[], input: PlanInput<O>): PlanState {
  const stop = (code: ProblemCode): PlanState => ({ plan: null, problem: new Problem(code) });
  if (!files.length) return stop('no-files');
  if (files.some((file) => file.status === 'problem')) return stop('files-need-attention');
  if (files.some((file) => file.status === 'opening')) return stop('files-opening');
  if (input.docs.length < (tool.manifest.minFiles ?? 1)) return stop('one-more-file');
  try {
    return { plan: tool.plan(input), problem: null };
  } catch (error) {
    if (error instanceof Problem) return { plan: null, problem: error };
    throw error;
  }
}

/** Zero means that the number is not known before the work is done. */
export function countOutputs(plan: Plan | null): number {
  if (!plan) return 0;
  if ('outputs' in plan) return plan.outputs.length;
  if (plan.kind === 'render') return plan.files.reduce((sum, file) => sum + file.pages.length, 0);
  return 0;
}

/** The name of the first new file, when the plan already knows it. */
export const firstName = (plan: Plan | null): string | null => (plan && 'outputs' in plan ? (plan.outputs[0] ? baseName(plan.outputs[0].name) : null) : null);

export const itemsOf = (items: PageItem[], fileId: string): PageItem[] => items.filter((item) => item.fileId === fileId);

/** True when the pages are exactly those of the files, in order, with no turn. */
export function isUntouched(items: PageItem[], docs: Doc[]): boolean {
  const total = docs.reduce((sum, doc) => sum + doc.pages.length, 0);
  let at = 0;
  return items.length === total && fileOrder(items).every((id) => {
    const count = docs.find((doc) => doc.id === id)?.pages.length ?? 0;
    const own = items.slice(at, (at += count));
    return own.every((item, i) => item.fileId === id && item.page === i + 1 && item.turn === 0);
  });
}

/** The kinds of files that at least one of the tools takes. */
export function kindsTaken(tools: { logic: { manifest: Manifest } }[]): FileKind[] {
  return FILE_KINDS.filter((kind) => tools.some(({ logic }) => logic.manifest.accepts.includes(kind)));
}

/** A tool for one file is also offered for several: it then keeps the first one and says so. */
export function fitsTool(manifest: Manifest, kinds: ReadonlySet<FileKind>): boolean {
  // Only a document needs the Office engine. Merge takes PDFs and pictures without it.
  if (manifest.needsOffice && [...kinds].every(hasPages)) return false;
  return [...kinds].every((kind) => manifest.accepts.includes(kind));
}

/** Tools to offer after a result: the first one of each group of the menu, then the second one, and so on. Several files need a tool that takes several. */
export function nextTools<T extends { logic: { manifest: Manifest } }>(tools: T[], currentId: string, kind: FileKind, count: number, limit: number): T[] {
  // Nobody turns a PDF into a document to make it a PDF again.
  if (!hasPages(kind)) return [];
  const fitting = tools.filter(({ logic: { manifest } }) =>
    manifest.id !== currentId && !manifest.needsOffice && manifest.accepts.includes(kind) && (count === 1 || manifest.maxFiles === null) && (kind === 'pdf' || manifest.accepts.length === 1 || count > 1));
  const seen = new Map<Category, number>();
  const placed = fitting.map((tool) => {
    const { category } = tool.logic.manifest;
    const place = seen.get(category) ?? 0;
    seen.set(category, place + 1);
    return { tool, place };
  });
  return placed.sort((a, b) => a.place - b.place).slice(0, limit).map(({ tool }) => tool);
}
