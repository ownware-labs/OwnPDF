import { Problem } from '../../core/errors.ts';
import { pdfName, toRef, type ToolLogic } from '../../core/tool.ts';

export const deletePages: ToolLogic<object> = {
  manifest: {
    id: 'delete', category: 'organize', order: 4, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'pick', drops: true, writesFile: true, nameable: true,
    step: { makes: 'pdf' },
  },
  defaults: {},
  plan(input) {
    const rest = input.items.filter((item) => !item.picked);
    if (rest.length === input.items.length) throw new Problem('pick-pages');
    if (!rest.length) throw new Problem('cannot-remove-all');
    const name = pdfName(input);
    return { kind: 'assemble', archive: name, outputs: [{ name, pages: rest.map(toRef), bookmarks: [], fitA4: false, keepInfo: true }] };
  },
};
