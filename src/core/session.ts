import {
  duplicatePicked, fileOrder, moveFileBefore, movePagesBefore, pickWhere, shiftFile, shiftPicked, sortByName, togglePick, turnWhere,
} from './arrange.ts';
import { Problem, type ProblemCode, type StepPlace } from './errors.ts';
import { FILE_KINDS } from './fileKinds.ts';
import { formatPages, parseRanges, rangesToPages } from './ranges.ts';
import type { Doc, FileFacts, FileKind, PageItem } from './types.ts';

/** The whole state of the open files, the mat, one job and its result. The file bytes are not here. */

export interface FileEntry {
  id: string;
  name: string;
  size: number;
  status: 'opening' | 'ready' | 'problem';
  problem: ProblemCode | null;
  facts: FileFacts | null;
}

/** What the user must know about a new file. "detail" is the name of the source file. */
export interface Note { code: ProblemCode; detail: string; pages?: number[]; count?: number }
/** "before" is the size of the original, for a tool that makes files smaller. */
export interface ResultFile { id: string; name: string; size: number; pages: number | null; before?: number }
export interface Result { files: ResultFile[]; archive: string; notes: Note[] }
export type MatView = 'files' | 'pages';

export interface Session {
  files: FileEntry[];
  items: PageItem[];
  options: object;
  outName: string | null;
  view: MatView;
  /** What the user typed in the page field. Null means: show the picked pages. */
  pickText: string | null;
  anchor: string | null;
  copies: number;
  job: { done: number; total: number; step?: StepPlace } | null;
  failure: { code: ProblemCode; detail: string; step?: StepPlace | null } | null;
  result: Result | null;
  notice: 'too-many-files' | 'archive-skipped' | null;
  /** The tool that the options and the view belong to. Null means the home page. */
  tool: string | null;
  rules: ToolRules;
}

/** What the open tool needs from a file. The home page takes every file and writes none. */
export interface ToolRules {
  writesFile: boolean; mends: boolean; accepts: FileKind[]; maxFiles: number | null;
  /** The options describe one file, such as marks on its pages. Another file starts with these. Null: the options are settings and stay. */
  fresh: object | null;
  /** The names of those options that the next file takes over all the same. */
  kept: string[];
}
export const OPEN_RULES: ToolRules = { writesFile: false, mends: false, accepts: FILE_KINDS, maxFiles: null, fresh: null, kept: [] };
/** The options that another file starts with. */
const nextOptions = ({ options, rules: { fresh, kept } }: Session): object => (fresh ? { ...fresh, ...Object.fromEntries(Object.entries(options).filter(([name]) => kept.includes(name))) } : options);

export type Action =
  | { type: 'add'; files: { id: string; name: string; size: number }[] }
  | { type: 'opening'; id: string }
  | { type: 'opened'; id: string; facts: FileFacts }
  /** A ZIP file goes away and the files in it take its place. "skipped" counts the files that nothing here can read. */
  | { type: 'unpacked'; id: string; files: { id: string; name: string; size: number }[]; skipped: number }
  | { type: 'open-failed'; id: string; problem: ProblemCode }
  | { type: 'remove-file'; id: string }
  | { type: 'shift-file'; id: string; by: -1 | 1 }
  | { type: 'drop-file'; id: string; before: string | null }
  | { type: 'turn-file'; id: string; by: number }
  | { type: 'turn-all'; by: number }
  | { type: 'sort' }
  | { type: 'reset-pages' }
  | { type: 'pick'; id: string; extend: boolean }
  | { type: 'pick-all'; on: boolean }
  | { type: 'pick-text'; text: string }
  | { type: 'turn-picked'; by: number }
  | { type: 'turn-page'; id: string; by: number }
  | { type: 'shift-picked'; by: -1 | 1 }
  | { type: 'drop-page'; id: string; before: string | null }
  | { type: 'remove-picked' }
  | { type: 'copy-picked' }
  | { type: 'cut'; id: string }
  | { type: 'view'; view: MatView }
  | { type: 'options'; patch: object }
  | { type: 'name'; name: string }
  | { type: 'use-tool'; tool: string | null; options: object; view: MatView; rules: ToolRules }
  | { type: 'job'; done: number; total: number; step?: StepPlace }
  | { type: 'job-failed'; code: ProblemCode; detail: string; step?: StepPlace | null }
  | { type: 'job-stopped' }
  | { type: 'job-done'; result: Result }
  | { type: 'back-to-edit' }
  | { type: 'clear' };

export const emptySession: Session = {
  files: [], items: [], options: {}, outName: null, view: 'files', pickText: null, anchor: null, copies: 0,
  job: null, failure: null, result: null, notice: null, tool: null, rules: OPEN_RULES,
};

export const pagesOf = (id: string, facts: FileFacts): PageItem[] =>
  facts.pages.map((_, i) => ({ id: `${id}:${i + 1}`, fileId: id, page: i + 1, turn: 0, picked: false, cutAfter: false }));

/** Files open at different speeds. New pages go after the nearest earlier file that is already there. */
function insertPages(session: Session, id: string, facts: FileFacts): PageItem[] {
  const items = session.items.filter((item) => item.fileId !== id);
  const earlier = session.files.slice(0, session.files.findIndex((file) => file.id === id)).map((file) => file.id);
  const at = items.findLastIndex((item) => earlier.includes(item.fileId)) + 1;
  return [...items.slice(0, at), ...pagesOf(id, facts), ...items.slice(at)];
}

/** Ready files in mat order. */
export function sessionDocs(session: Session): Doc[] {
  const byId = new Map(session.files.map((file) => [file.id, file]));
  return fileOrder(session.items).flatMap((id) => {
    const file = byId.get(id);
    return file?.facts ? [{ id, name: file.name, size: file.size, ...file.facts }] : [];
  });
}

export const pickedPages = (items: PageItem[]): number[] => items.flatMap((item, i) => (item.picked ? [i + 1] : []));
export const pickFieldText = (session: Session): string => session.pickText ?? formatPages(pickedPages(session.items));

/** The problem with the typed page numbers, or null. An empty field is not a problem yet. */
export function pickFieldProblem(session: Session): Problem | null {
  if (!session.pickText?.trim()) return null;
  try {
    parseRanges(session.pickText, session.items.length);
    return null;
  } catch (error) {
    if (error instanceof Problem) return error;
    throw error;
  }
}

function pickByText(session: Session, text: string): Session {
  let pages = new Set<number>();
  try {
    if (text.trim()) pages = new Set(rangesToPages(parseRanges(text, session.items.length)));
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return { ...session, pickText: text };
  }
  return { ...session, pickText: text, anchor: null, items: pickWhere(session.items, (_, i) => pages.has(i + 1)) };
}

const opening = (file: { id: string; name: string; size: number }): FileEntry => ({ ...file, status: 'opening', problem: null, facts: null });

const withFile = (session: Session, id: string, patch: Partial<FileEntry>): FileEntry[] =>
  session.files.map((file) => (file.id === id ? { ...file, ...patch } : file));

/** A file with no page left on the mat is no longer part of the work. */
function dropEmptyFiles(session: Session): Session {
  const used = new Set(session.items.map((item) => item.fileId));
  return { ...session, files: session.files.filter((file) => file.status !== 'ready' || used.has(file.id)) };
}

/** The one place that decides if an open file can be used. A tool that writes needs full access. */
function settle(session: Session, id: string, facts: FileFacts): Session {
  const { accepts, mends, writesFile } = session.rules;
  const problem = !accepts.includes(facts.kind) ? 'wrong-kind' : facts.rescued && !mends ? 'needs-repair' : writesFile && facts.guard === 'restricted' ? 'restricted' : null;
  if (problem) {
    return {
      ...session, files: withFile(session, id, { status: 'problem', problem, facts }),
      items: session.items.filter((item) => item.fileId !== id),
    };
  }
  const there = session.items.some((item) => item.fileId === id);
  return { ...session, files: withFile(session, id, { status: 'ready', problem: null, facts }), items: there ? session.items : insertPages(session, id, facts) };
}

const settleAll = (session: Session): Session =>
  session.files.reduce((next, file) => (file.facts && file.status !== 'opening' ? settle(next, file.id, file.facts) : next), session);

/** The files that the tool takes when several come at once. */
export const taken = <T>(files: T[], { maxFiles }: Pick<ToolRules, 'maxFiles'>): T[] => files.slice(0, maxFiles ?? undefined);

/** A tool with a limit keeps the first files, in mat order. Files that could not open come last. */
function limitFiles(session: Session): Session {
  const { maxFiles } = session.rules;
  if (maxFiles === null || session.files.length <= maxFiles) return session;
  const order = [...fileOrder(session.items), ...session.files.filter((file) => file.status !== 'ready').map((file) => file.id)];
  const keep = new Set(order.slice(0, maxFiles));
  return {
    ...session, notice: 'too-many-files',
    files: session.files.filter((file) => keep.has(file.id)), items: session.items.filter((item) => keep.has(item.fileId)),
  };
}

function change(session: Session, action: Action): Session {
  const setItems = (items: PageItem[]): Session => ({ ...session, items, pickText: null });
  switch (action.type) {
    case 'add': {
      const { maxFiles } = session.rules;
      const added = taken(action.files.map(opening), session.rules);
      if (!added.length) return session;
      const notice = added.length < action.files.length ? 'too-many-files' : null;
      if (maxFiles === 1) return { ...session, options: nextOptions(session), files: added, items: [], outName: null, pickText: null, anchor: null, notice };
      // A tool with a limit lets the first files on the mat go, so that the newest ones have a place.
      const order = [...session.files.filter((file) => file.status !== 'ready').map((file) => file.id), ...fileOrder(session.items)];
      const kept = maxFiles === null ? session.files : order.slice(Math.max(0, order.length + added.length - maxFiles)).map((id) => session.files.find((file) => file.id === id)!);
      return { ...session, files: [...kept, ...added], items: session.items.filter((item) => kept.some((file) => file.id === item.fileId)), notice };
    }
    case 'opening': return { ...session, files: withFile(session, action.id, { status: 'opening', problem: null }) };
    case 'opened': {
      if (!session.files.some((file) => file.id === action.id)) return session;
      const next = settle(session, action.id, action.facts);
      // The user can type page numbers before the file is ready.
      return next.pickText === null ? next : pickByText(next, next.pickText);
    }
    case 'unpacked': {
      const files = session.files.flatMap((file) => (file.id === action.id ? action.files.map(opening) : [file]));
      return limitFiles({ ...session, files, notice: action.skipped ? 'archive-skipped' : session.notice });
    }
    case 'open-failed': return { ...session, files: withFile(session, action.id, { status: 'problem', problem: action.problem }) };
    case 'remove-file':
      return {
        ...session, pickText: null, notice: null,
        files: session.files.filter((file) => file.id !== action.id), items: session.items.filter((item) => item.fileId !== action.id),
      };
    case 'shift-file': return setItems(shiftFile(session.items, action.id, action.by));
    case 'drop-file': return setItems(moveFileBefore(session.items, action.id, action.before));
    case 'turn-file': return setItems(turnWhere(session.items, (item) => item.fileId === action.id, action.by));
    case 'turn-all': return setItems(turnWhere(session.items, () => true, action.by));
    case 'sort': return setItems(sortByName(session.items, session.files));
    case 'reset-pages':
      return { ...setItems(session.files.flatMap((file) => (file.facts && file.status === 'ready' ? pagesOf(file.id, file.facts) : []))), anchor: null };
    case 'pick':
      return { ...setItems(togglePick(session.items, action.id, action.extend ? session.anchor : null)), anchor: action.id };
    case 'pick-all': return { ...setItems(pickWhere(session.items, () => action.on)), anchor: null };
    case 'pick-text': return pickByText(session, action.text);
    case 'turn-picked': return setItems(turnWhere(session.items, (item) => item.picked, action.by));
    case 'turn-page': return setItems(turnWhere(session.items, (item) => item.id === action.id, action.by));
    case 'shift-picked': return setItems(shiftPicked(session.items, action.by));
    case 'drop-page': {
      const dragged = session.items.find((item) => item.id === action.id);
      const ids = new Set(dragged?.picked ? session.items.filter((item) => item.picked).map((item) => item.id) : [action.id]);
      return setItems(movePagesBefore(session.items, ids, action.before));
    }
    case 'remove-picked': return dropEmptyFiles({ ...setItems(session.items.filter((item) => !item.picked)), anchor: null });
    case 'copy-picked': {
      let copies = session.copies;
      const items = duplicatePicked(session.items, (item) => `${item.fileId}:${item.page}+${(copies += 1)}`);
      return { ...setItems(items), copies };
    }
    case 'cut': return { ...session, items: session.items.map((item) => (item.id === action.id ? { ...item, cutAfter: !item.cutAfter } : item)) };
    case 'view': return { ...session, view: action.view };
    case 'options': return { ...session, options: { ...session.options, ...action.patch } };
    case 'name': return { ...session, outName: action.name };
    case 'use-tool':
      return limitFiles(settleAll({
        ...session, tool: action.tool, rules: action.rules, options: action.options, view: action.view, outName: null, pickText: null, anchor: null, failure: null, result: null, job: null, notice: null,
        items: pickWhere(session.items, () => false).map((item) => (item.cutAfter ? { ...item, cutAfter: false } : item)),
      }));
    case 'job': return { ...session, job: { done: action.done, total: action.total, step: action.step }, failure: null };
    case 'job-failed': return { ...session, job: null, failure: { code: action.code, detail: action.detail, step: action.step } };
    case 'job-stopped': return { ...session, job: null };
    case 'job-done': return { ...session, job: null, failure: null, result: action.result };
    case 'back-to-edit': return { ...session, result: null };
    case 'clear': return { ...emptySession, tool: session.tool, rules: session.rules, options: nextOptions(session), view: session.view };
  }
}

const KEEPS_FAILURE = new Set<Action['type']>(['job', 'job-failed', 'job-stopped', 'job-done', 'view', 'opening', 'opened', 'unpacked']);

/** Any change to the work also removes an old error message, because it may no longer be true. */
export function reduce(session: Session, action: Action): Session {
  const next = change(session, action);
  return next.failure && !KEEPS_FAILURE.has(action.type) ? { ...next, failure: null } : next;
}
