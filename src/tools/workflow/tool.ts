import { Problem } from '../../core/errors.ts';
import type { ToolLogic } from '../../core/tool.ts';
import { RUN } from '../../core/workflow/workflow.ts';

/** The page that makes and keeps workflows. It takes no files: each saved workflow is a tool of its own. */
export const workflow: ToolLogic<object> = {
  manifest: { id: RUN, category: 'repeat', order: 1, accepts: [], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: false, nameable: false },
  defaults: {},
  plan() {
    throw new Problem('nothing-changed');
  },
};
