import { Problem } from '../../core/errors.ts';
import { changedAnswers, type FillOptions } from '../../core/forms.ts';
import { pdfName, type ToolLogic } from '../../core/tool.ts';

export const fillForms: ToolLogic<FillOptions> = {
  manifest: {
    id: 'fill-forms', category: 'edit', order: 3, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: true, nameable: true, editor: { kind: 'form' },
  },
  defaults: { page: 1, fields: null, answers: {}, lock: false },
  plan(input) {
    const { fields, answers, lock } = input.options;
    if (!fields) throw new Problem('reading-fields');
    if (!fields.length) throw new Problem('no-fields');
    const changed = changedAnswers(fields, answers);
    if (!Object.keys(changed).length) throw new Problem('nothing-filled');
    return { kind: 'fill', archive: '', outputs: [{ fileId: input.docs[0]!.id, name: pdfName(input), answers: changed, lock }] };
  },
};
