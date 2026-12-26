import { Problem, type ProblemCode, type StepPlace } from '../errors.ts';
import type { Picture } from '../marks.ts';
import { parseRanges, rangesToPages } from '../ranges.ts';
import { pagesOf, type Note } from '../session.ts';
import { makePlan, type Lang, type Manifest, type ToolLogic } from '../tool.ts';
import type { Doc, JobPlan, PageItem } from '../types.ts';
import type { Step } from './workflow.ts';

/** The rules for the steps of a workflow. */

export type AnyTool = ToolLogic<object>;
export type FindTool = (id: string) => AnyTool | null;

/** Can this tool work after that one? Null: it is the first step. */
export function canFollow(next: Manifest, before: Manifest | null): boolean {
  if (!next.step) return false;
  if (!before) return true;
  return next.step.only !== 'first' && before.step?.only !== 'last' && next.accepts.includes(before.step!.makes);
}

/** The usual turn is a quarter to the right. A tool that turns pages has no use for zero. */
export const newStep = ({ manifest, defaults }: AnyTool): Step =>
  ({ tool: manifest.id, options: { ...defaults, ...manifest.step?.start }, pages: '', turn: manifest.pageMode === 'turn' ? 90 : 0 });

/** Which pages a step is for, when the user otherwise selects them on the mat. */
export const asksForPages = ({ pageMode }: Manifest): boolean => pageMode === 'pick' || pageMode === 'turn';

function stepItems({ pageMode }: Manifest, { pages, turn }: Step, docs: Doc[]): PageItem[] {
  return docs.flatMap((doc) => {
    const items = pagesOf(doc.id, doc);
    // To turn all pages is common, so an empty field means that. To take out all pages is not.
    if (pageMode === 'turn' && !pages.trim()) return items.map((item) => ({ ...item, turn }));
    if (pageMode !== 'pick' && pageMode !== 'turn') return items;
    const chosen = new Set(rangesToPages(parseRanges(pages, items.length)));
    return items.map((item) => (!chosen.has(item.page) ? item : pageMode === 'turn' ? { ...item, turn } : { ...item, picked: true }));
  });
}

/** One job of a step. No plan: there is nothing to do, and the files go on as they are. */
export interface StepJob { docs: Doc[]; plan: JobPlan | null }

/** The files can go on only when they are already what the step makes. A picture without words does not become a PDF by itself. */
export const passes = ({ step }: Manifest, code: ProblemCode, docs: Pick<Doc, 'kind'>[]): boolean =>
  Boolean(step?.passes?.includes(code)) && docs.every((doc) => doc.kind === step!.makes);

/** Only the last step adds its ending to a name. The files between two steps are nobody's result. */
export const suffixAt = ({ at, of }: StepPlace, suffix: string): string => (at === of ? suffix : '');

/** The jobs of one step. A tool for one file runs once for each file. */
export function stepJobs(tool: AnyTool, step: Step, docs: Doc[], suffix: string, lang: Lang): StepJob[] {
  const { manifest } = tool;
  return (manifest.maxFiles === 1 ? docs.map((doc) => [doc]) : [docs]).map((group): StepJob => {
    const files = group.map((doc) => ({ id: doc.id, name: doc.name, size: doc.size, status: 'ready' as const, problem: null, facts: doc }));
    const { plan, problem } = makePlan(tool, files, { docs: group, items: stepItems(manifest, step, group), options: step.options, outName: null, suffix, lang });
    if (problem && !passes(manifest, problem.code, group)) throw problem;
    return { docs: group, plan: plan && plan.kind !== 'chain' ? plan : null };
  });
}

/** Problems that depend on the file and not on the step. */
const FILE_ONLY = new Set<ProblemCode>(['range-outside']);
/** Nobody types this number by chance, so "all pages" is not mistaken for some pages. */
const TRIAL_PAGES = 997;

/** Tries a step with a made-up file. Null: the step is complete. */
export function stepProblem(tool: AnyTool, step: Step, lang: Lang): ProblemCode | null {
  const kind = tool.manifest.accepts[0]!;
  const doc: Doc = { id: 'trial', name: 'trial', size: 1, kind, format: kind === 'image' ? 'png' : 'pdf', guard: 'none', printable: true, pages: Array.from({ length: TRIAL_PAGES }, () => ({ width: 595, height: 842 })) };
  try {
    stepJobs(tool, step, [doc], '', lang);
    return null;
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return FILE_ONLY.has(error.code) ? null : error.code;
  }
}

/** One entry for each step: what is wrong with it, or null. */
export function checkSteps(steps: Step[], find: FindTool, lang: Lang): (ProblemCode | null)[] {
  return steps.map((step, i) => {
    const tool = find(step.tool);
    if (!tool?.manifest.step) return 'step-unknown';
    if (!canFollow(tool.manifest, i ? (find(steps[i - 1]!.tool)?.manifest ?? null) : null)) return 'step-order';
    return stepProblem(tool, step, lang);
  });
}

const withSecrets = (step: Step, find: FindTool, value: (stand: string) => string): Step => {
  const secrets = Object.entries(find(step.tool)?.manifest.step?.secrets ?? {});
  return secrets.length ? { ...step, options: { ...step.options, ...Object.fromEntries(secrets.map(([name, stand]) => [name, value(stand)])) } } : step;
};
/** A workflow is stored without its passwords. */
export const hideSecrets = (step: Step, find: FindTool): Step => withSecrets(step, find, () => '');
/** While somebody makes a workflow, its passwords are not known yet and not missing. */
export const assumeSecrets = (step: Step, find: FindTool): Step => withSecrets(step, find, (stand) => stand);

export const isPicture = (value: unknown): value is Picture => typeof value === 'object' && value !== null && 'asset' in value && 'src' in value;
/** The pictures in the settings of a step. Their data is in "src". */
export const picturesOf = (step: Step): Picture[] => Object.values(step.options).filter(isPicture);

/** All notes of a run, each one once. A file that gets a new password at the end did not lose its old one. */
export function chainNotes(steps: Step[], find: FindTool, notes: Note[]): Note[] {
  const locks = Boolean(find(steps.at(-1)?.tool ?? '')?.manifest.step?.secrets);
  const seen = new Set<string>();
  return notes.filter(({ code, detail }) => {
    const key = `${code} ${detail}`;
    if (seen.has(key) || (locks && code === 'unprotected')) return false;
    seen.add(key);
    return true;
  });
}
