import type { Turn } from '../geometry.ts';

/** A workflow is a name and a list of steps. A step is a tool with its settings. */

export interface Step {
  /** The id of the tool. */
  tool: string;
  options: object;
  /** Page numbers, for a tool that otherwise works with the pages that the user selects. */
  pages: string;
  /** For the tool that turns pages. */
  turn: Turn;
}

export interface Workflow { id: string; name: string; steps: Step[] }
/** In the order of their names, with "Step 2" before "Step 10". */
export const byName = (list: Workflow[]): Workflow[] => [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

export const MAX_STEPS = 20;
export const MAX_NAME = 200;

/** The address of the page that runs a workflow. It is also the id of its tool. */
export const RUN = 'workflow';
export const runId = (id: string): string => `${RUN}/${id}`;
