import { newEditState, planEdit, type EditState } from '../../core/editing.ts';
import type { ToolLogic } from '../../core/tool.ts';

export const sign: ToolLogic<EditState> = {
  manifest: {
    id: 'sign', category: 'protect', order: 3, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: true, nameable: true,
    editor: { kind: 'marks', tools: ['signature', 'initials', 'date', 'text', 'check', 'cross', 'picture'] },
  },
  defaults: newEditState(),
  plan: planEdit,
};
