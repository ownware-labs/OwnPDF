import { Problem } from '../../core/errors.ts';
import { withExtension } from '../../core/fileNames.ts';
import { eachPdfName, type ToolLogic } from '../../core/tool.ts';

export const unlock: ToolLogic<object> = {
  manifest: { id: 'unlock', category: 'protect', order: 2, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true },
  defaults: {},
  plan(input) {
    // Files without protection stay out: a new copy of them would be the same.
    const docs = input.docs.filter((doc) => doc.guard !== 'none');
    if (!docs.length) throw new Problem('not-protected');
    const names = eachPdfName({ ...input, docs });
    return { kind: 'security', lock: null, archive: withExtension(input.suffix, 'zip'), outputs: docs.map((doc, i) => ({ fileId: doc.id, name: names[i]! })) };
  },
};
