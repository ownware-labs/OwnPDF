import type { Level } from '../../core/archive/level.ts';
import { withExtension } from '../../core/fileNames.ts';
import { eachPdfName, type ToolLogic } from '../../core/tool.ts';

export interface PdfaOptions { level: Level }

export const pdfToPdfa: ToolLogic<PdfaOptions> = {
  manifest: { id: 'pdf-to-pdfa', category: 'from-pdf', order: 8, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true, step: { makes: 'pdf', only: 'last', choices: { level: ['2b', '2u', '3b'] } } },
  defaults: { level: '2b' },
  plan(input) {
    const names = eachPdfName(input);
    return { kind: 'archive', level: input.options.level, archive: withExtension(input.suffix, 'zip'), outputs: input.docs.map((doc, i) => ({ fileId: doc.id, name: names[i]! })) };
  },
};
