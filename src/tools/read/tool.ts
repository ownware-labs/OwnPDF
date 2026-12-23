import { Problem } from '../../core/errors.ts';
import type { ToolLogic } from '../../core/tool.ts';

export const read: ToolLogic<object> = {
  manifest: {
    id: 'read', category: 'edit', order: 1, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: false, nameable: false,
  },
  defaults: {},
  plan() {
    throw new Problem('nothing-changed');
  },
};
