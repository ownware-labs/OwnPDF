import { withExtension } from '../../core/fileNames.ts';
import { eachPdfName, type ToolLogic } from '../../core/tool.ts';

export const repair: ToolLogic<object> = {
  manifest: { id: 'repair', category: 'improve', order: 3, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true, mends: true, step: { makes: 'pdf' } },
  defaults: {},
  plan(input) {
    const names = eachPdfName(input);
    return { kind: 'repair', archive: withExtension(input.suffix, 'zip'), outputs: input.docs.map((doc, i) => ({ fileId: doc.id, name: names[i]! })) };
  },
};
