import type { ProblemCode } from '../errors.ts';
import type { Turn } from '../geometry.ts';
import type { Lang, Manifest } from '../tool.ts';
import { assumeSecrets, canFollow, checkSteps, hideSecrets, newStep, type AnyTool, type FindTool } from './steps.ts';
import { MAX_NAME, MAX_STEPS, type Step, type Workflow } from './workflow.ts';

/** A workflow while somebody makes it. No id: it is new. */
export interface Draft { id: string | null; name: string; steps: Step[]; /** The step whose settings are open. */ at: number }

export type DraftAction =
  | { type: 'add'; tool: AnyTool }
  | { type: 'remove'; at: number }
  | { type: 'shift'; at: number; by: -1 | 1 }
  | { type: 'open'; at: number }
  | { type: 'set'; patch: object }
  | { type: 'pages'; pages: string }
  | { type: 'turn'; turn: Turn }
  | { type: 'name'; name: string };

export const emptyDraft: Draft = { id: null, name: '', steps: [], at: 0 };
export const draftOf = ({ id, name, steps }: Workflow): Draft => ({ id, name, steps, at: 0 });

export function changeDraft(draft: Draft, action: DraftAction): Draft {
  const { steps, at } = draft;
  const change = (patch: (step: Step) => Partial<Step>): Draft => ({ ...draft, steps: steps.map((step, i) => (i === at ? { ...step, ...patch(step) } : step)) });
  switch (action.type) {
    case 'add': return { ...draft, steps: [...steps, newStep(action.tool)], at: steps.length };
    case 'remove': {
      const left = steps.filter((_, i) => i !== action.at);
      return { ...draft, steps: left, at: Math.max(0, Math.min(at > action.at ? at - 1 : at, left.length - 1)) };
    }
    case 'shift': {
      const to = action.at + action.by;
      if (!steps[action.at] || !steps[to]) return draft;
      const next = [...steps];
      [next[action.at], next[to]] = [steps[to], steps[action.at]!];
      return { ...draft, steps: next, at: at === action.at ? to : at === to ? action.at : at };
    }
    case 'open': return steps[action.at] ? { ...draft, at: action.at } : draft;
    case 'set': return change((step) => ({ options: { ...step.options, ...action.patch } }));
    case 'pages': return change(() => ({ pages: action.pages }));
    case 'turn': return change(() => ({ turn: action.turn }));
    case 'name': return { ...draft, name: action.name };
  }
}

/** What is wrong with each step. A password is not missing here: the run asks for it. */
export const draftChecks = ({ steps }: Draft, find: FindTool, lang: Lang): (ProblemCode | null)[] =>
  checkSteps(steps.map((step) => assumeSecrets(step, find)), find, lang);

/** Why the workflow cannot be saved yet, or null. */
export const draftProblem = (draft: Draft, checks: (ProblemCode | null)[]): ProblemCode | null =>
  (!draft.steps.length ? 'step-missing' : (checks.find((code) => code !== null) ?? (draft.name.trim() ? null : 'name-missing')));

/** Can this tool be the next step? */
export function fitsNext({ steps }: Draft, manifest: Manifest, find: FindTool): boolean {
  const last = steps.at(-1);
  return steps.length < MAX_STEPS && canFollow(manifest, last ? (find(last.tool)?.manifest ?? null) : null);
}

export const finishDraft = ({ name, steps }: Draft, id: string, find: FindTool): Workflow =>
  ({ id, name: name.trim().slice(0, MAX_NAME), steps: steps.map((step) => hideSecrets(step, find)) });
