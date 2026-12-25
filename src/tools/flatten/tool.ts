import { withExtension } from '../../core/fileNames.ts';
import { eachPdfName, type ToolLogic } from '../../core/tool.ts';

export interface FlattenOptions { mode: 'marks' | 'pictures'; dpi: number }

export const flatten: ToolLogic<FlattenOptions> = {
  manifest: { id: 'flatten', category: 'edit', order: 8, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true },
  defaults: { mode: 'marks', dpi: 150 },
  plan(input) {
    const names = eachPdfName(input);
    return { kind: 'flatten', ...input.options, archive: withExtension(input.suffix, 'zip'), outputs: input.docs.map((doc, i) => ({ fileId: doc.id, name: names[i]! })) };
  },
};
