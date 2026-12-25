import { LEVELS, type Level } from '../../core/compress.ts';
import { Problem } from '../../core/errors.ts';
import { withExtension } from '../../core/fileNames.ts';
import { eachPdfName, type ToolLogic } from '../../core/tool.ts';

export interface CompressOptions { mode: 'level' | 'target'; level: Level; targetMb: number }

export const compress: ToolLogic<CompressOptions> = {
  manifest: { id: 'compress', category: 'improve', order: 1, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true, step: { makes: 'pdf', choices: { mode: ['level', 'target'], level: ['light', 'medium', 'strong'] } } },
  defaults: { mode: 'level', level: 'medium', targetMb: 2 },
  plan(input) {
    const { mode, level, targetMb } = input.options;
    if (mode === 'target' && !(targetMb > 0)) throw new Problem('bad-number');
    const names = eachPdfName(input);
    return {
      kind: 'compress', goal: mode === 'level' ? { squeeze: LEVELS[level] } : { maxBytes: Math.round(targetMb * 1_000_000) },
      archive: withExtension(input.suffix, 'zip'), outputs: input.docs.map((doc, i) => ({ fileId: doc.id, name: names[i]! })),
    };
  },
};
