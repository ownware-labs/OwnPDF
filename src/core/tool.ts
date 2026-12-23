import { fileOrder } from './arrange.ts';
import { Problem, type ProblemCode } from './errors.ts';
import { baseName, withExtension } from './fileNames.ts';
import type { FileEntry, MatView } from './session.ts';
import type { Doc, FileKind, PageItem, PageRef, Plan } from './types.ts';

export const LANGS = ['en', 'ms', 'zh'] as const;
export type Lang = (typeof LANGS)[number];

export const CATEGORIES = ['organize', 'improve', 'to-pdf', 'from-pdf', 'edit', 'protect', 'repeat'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Manifest {
  id: string;
  category: Category;
  /** Place inside the category. */
  order: number;
  accepts: FileKind[];
  maxFiles: number | null;
  /** The first view is the one that opens. */
  views: MatView[];
  /** What a click on a page does. */
  pageMode: 'arrange' | 'turn' | 'pick' | 'cut' | 'show';
  /** False only for the reader. */
  writesFile: boolean;
  /** The user can name the new file when there is only one. */
  nameable: boolean;
}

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
}

export interface ToolLogic<O extends object> {
  manifest: Manifest;
  defaults: O;
  /** Returns the work to do. Throws a Problem when the user must do something first. */
  plan: (input: PlanInput<O>) => Plan;
  /** What the options mean for the pages on the mat. */
  marks?: (items: PageItem[], options: O) => PageMarks;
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

export const toRef = (item: PageItem): PageRef => ({ fileId: item.fileId, page: item.page, turn: item.turn });

export type PlanState = { plan: Plan; problem: null } | { plan: null; problem: Problem };

/** Checks what every tool needs, then asks the tool for its plan. */
export function makePlan<O extends object>(tool: ToolLogic<O>, files: FileEntry[], input: PlanInput<O>): PlanState {
  const stop = (code: ProblemCode): PlanState => ({ plan: null, problem: new Problem(code) });
  if (!files.length) return stop('no-files');
  if (files.some((file) => file.status === 'problem')) return stop('files-need-attention');
  if (files.some((file) => file.status === 'opening')) return stop('files-opening');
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
  if (plan.kind === 'assemble' || plan.kind === 'images-to-pdf') return plan.outputs.length;
  if (plan.kind === 'render') return plan.files.reduce((sum, file) => sum + file.pages.length, 0);
  return 0;
}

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

/** A tool for one file is also offered for several: it then keeps the first one and says so. */
export function fitsTool(manifest: Manifest, kinds: ReadonlySet<FileKind>): boolean {
  return [...kinds].every((kind) => manifest.accepts.includes(kind));
}

/** Tools to offer after a result, in menu order. Several files need a tool that takes several. */
export function nextTools<T extends { logic: { manifest: Manifest } }>(tools: T[], currentId: string, kind: FileKind, count: number, limit: number): T[] {
  return tools.filter(({ logic: { manifest } }) =>
    manifest.id !== currentId && manifest.accepts.includes(kind) && (count === 1 || manifest.maxFiles === null) && (kind === 'pdf' || manifest.accepts.length === 1 || count > 1),
  ).slice(0, limit);
}
