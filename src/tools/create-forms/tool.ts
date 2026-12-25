import { newEditState, planEdit, type EditState } from '../../core/editing.ts';
import type { ToolLogic } from '../../core/tool.ts';

export const createForms: ToolLogic<EditState> = {
  manifest: {
    id: 'create-forms', category: 'edit', order: 5, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: true, nameable: true,
    editor: { kind: 'marks', tools: ['field-text', 'field-check', 'field-radio', 'field-choice', 'text', 'line'] },
  },
  defaults: newEditState(),
  plan: planEdit,
};
