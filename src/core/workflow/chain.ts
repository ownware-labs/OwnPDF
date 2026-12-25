import { Problem } from '../errors.ts';
import { withExtension } from '../fileNames.ts';
import type { ToolLogic } from '../tool.ts';
import { checkSteps, stepJobs, type FindTool } from './steps.ts';
import { runId, type Step, type Workflow } from './workflow.ts';

/** The settings for one run: those of the steps that need a password, by the number of the step. */
export interface RunOptions { steps: Record<number, object> }

/** A saved workflow works like any other tool. Null: a step is from another version of OwnPDF. */
export function chainLogic(workflow: Workflow, find: FindTool): ToolLogic<RunOptions> | null {
  const tools = workflow.steps.map((step) => find(step.tool));
  const first = tools[0]?.manifest;
  if (!first || tools.some((tool) => !tool?.manifest.step)) return null;
  const ordered = tools.some((tool) => tool!.manifest.pageMode === 'arrange' || tool!.manifest.pageMode === 'order');
  const secret = workflow.steps.flatMap((step, i) => (tools[i]!.manifest.step!.secrets ? [[i, step.options]] : []));
  return {
    manifest: {
      id: runId(workflow.id), category: 'repeat', order: 2, accepts: first.accepts, maxFiles: null, views: ['files'], pageMode: ordered ? 'order' : 'show', writesFile: true, nameable: false,
      camera: first.camera, mends: first.mends, needsOffice: first.needsOffice,
    },
    defaults: { steps: Object.fromEntries(secret) },
    plan({ docs, options, suffix, lang }) {
      const steps = workflow.steps.map((step, i): Step => ({ ...step, options: options.steps[i] ?? step.options }));
      const problem = checkSteps(steps, find, lang).find((code) => code !== null);
      if (problem) throw new Problem(problem);
      // The first step can be tried with the real files before the work starts.
      stepJobs(tools[0]!, steps[0]!, docs, '', lang);
      return { kind: 'chain', steps, suffix, lang, archive: withExtension(workflow.name, 'zip') };
    },
  };
}
