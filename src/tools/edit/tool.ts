import { newEditState, planEdit, type EditState } from '../../core/editing.ts';
import type { ToolLogic } from '../../core/tool.ts';

export const edit: ToolLogic<EditState> = {
  manifest: {
    id: 'edit', category: 'edit', order: 2, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: true, nameable: true,
    editor: { kind: 'marks', tools: ['text', 'picture', 'highlight', 'draw', 'note', 'rect', 'ellipse', 'line', 'arrow', 'check', 'cross'] },
  },
  defaults: newEditState(),
  plan: planEdit,
};
