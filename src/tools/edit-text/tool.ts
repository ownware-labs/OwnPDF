import { newTextEditOptions, planTextEdit, type TextEditOptions } from '../../core/edit/options.ts';
import type { ToolLogic } from '../../core/tool.ts';

export const editText: ToolLogic<TextEditOptions> = {
  manifest: { id: 'edit-text', category: 'edit', order: 3, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: true, nameable: true, editor: { kind: 'text' } },
  defaults: newTextEditOptions(),
  plan: planTextEdit,
};
