import { Problem } from '../../core/errors.ts';
import { baseName, rangeName, uniqueNames, withExtension } from '../../core/fileNames.ts';
import { pdfName, toRef, type ToolLogic } from '../../core/tool.ts';

export interface ExtractOptions { joined: boolean }

export const extract: ToolLogic<ExtractOptions> = {
  manifest: {
    id: 'extract', category: 'organize', order: 3, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'pick', writesFile: true, nameable: true,
    step: { makes: 'pdf' },
  },
  defaults: { joined: true },
  plan(input) {
    const { docs, items, options, suffix } = input;
    const picked = items.filter((item) => item.picked);
    if (!picked.length) throw new Problem('pick-pages');
    const base = baseName(docs[0]!.name);
    const groups = options.joined ? [picked] : picked.map((item) => [item]);
    const names = options.joined ? [pdfName(input)] : uniqueNames(picked.map((item) => rangeName(base, [item.page], items.length)));
    return {
      kind: 'assemble', archive: withExtension(`${base} ${suffix}`, 'zip'),
      outputs: groups.map((group, i) => ({ name: names[i]!, pages: group.map(toRef), bookmarks: [], fitA4: false, keepInfo: false })),
    };
  },
};
