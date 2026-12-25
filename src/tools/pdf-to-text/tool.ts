import { planExport, type ToolLogic } from '../../core/tool.ts';

export interface PdfToTextOptions { layout: 'flow' | 'places'; withoutEdges: boolean }

export const pdfToText: ToolLogic<PdfToTextOptions> = {
  manifest: {
    id: 'pdf-to-text', category: 'from-pdf', order: 6, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true,
    step: { makes: 'text', choices: { layout: ['flow', 'places'] } },
  },
  defaults: { layout: 'flow', withoutEdges: true },
  plan: (input) => planExport(input, { format: 'txt', ...input.options }),
};
