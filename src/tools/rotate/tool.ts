import { fileOrder } from '../../core/arrange.ts';
import { Problem } from '../../core/errors.ts';
import { baseName, uniqueNames, withExtension } from '../../core/fileNames.ts';
import { itemsOf, pdfName, toRef, type ToolLogic } from '../../core/tool.ts';

export const rotate: ToolLogic<object> = {
  manifest: {
    id: 'rotate', category: 'organize', order: 6, accepts: ['pdf'], maxFiles: null, views: ['files', 'pages'], pageMode: 'turn', writesFile: true, nameable: true,
    step: { makes: 'pdf' },
  },
  defaults: {},
  plan(input) {
    const { docs, items, suffix } = input;
    const turned = fileOrder(items).filter((id) => itemsOf(items, id).some((item) => item.turn));
    if (!turned.length) throw new Problem('nothing-turned');
    const turnedDocs = turned.map((id) => docs.find((doc) => doc.id === id)!);
    const names = turned.length === 1 ? [pdfName({ ...input, docs: turnedDocs })]
      : uniqueNames(turnedDocs.map((doc) => withExtension(`${baseName(doc.name)} ${suffix}`, 'pdf')));
    return {
      kind: 'assemble', archive: withExtension(suffix, 'zip'),
      outputs: turned.map((id, i) => ({ name: names[i]!, pages: itemsOf(items, id).map(toRef), bookmarks: [], fitA4: false, keepInfo: true })),
    };
  },
};
