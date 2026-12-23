import { Problem } from '../../core/errors.ts';
import { isUntouched, pdfName, toRef, type ToolLogic } from '../../core/tool.ts';

export const organize: ToolLogic<object> = {
  manifest: {
    id: 'organize', category: 'organize', order: 5, accepts: ['pdf', 'image'], maxFiles: null, views: ['pages'], pageMode: 'arrange', writesFile: true, nameable: true,
  },
  defaults: {},
  plan(input) {
    const { docs, items } = input;
    if (docs.length === 1 && isUntouched(items, docs)) throw new Problem('nothing-changed');
    const name = pdfName(input);
    const keepInfo = docs.length === 1 && docs[0]!.kind === 'pdf';
    return { kind: 'assemble', archive: name, outputs: [{ name, pages: items.map(toRef), bookmarks: [], fitA4: false, keepInfo }] };
  },
};
