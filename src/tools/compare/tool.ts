import { COMPARE_DEFAULTS, currentResult, type CompareOptions } from '../../core/compare/options.ts';
import { Problem } from '../../core/errors.ts';
import { pdfName, type ToolLogic } from '../../core/tool.ts';

export const compare: ToolLogic<CompareOptions> = {
  manifest: {
    id: 'compare', category: 'protect', order: 6, accepts: ['pdf'], minFiles: 2, maxFiles: 2, views: ['files'], pageMode: 'order', writesFile: true, nameable: true, editor: { kind: 'compare' },
  },
  defaults: COMPARE_DEFAULTS,
  plan(input) {
    const { docs, options, lang } = input;
    const comparison = currentResult(docs, options);
    if (!comparison) throw new Problem('comparing');
    if (!comparison.changes.length) throw new Problem('no-changes');
    return { kind: 'compare', archive: '', outputs: [{ name: pdfName(input), old: docs[0]!.id, new: docs[1]!.id, comparison, every: options.every, lang }] };
  },
};
