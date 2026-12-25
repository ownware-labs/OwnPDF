import { planExport, type ToolLogic } from '../../core/tool.ts';

export interface PdfToWordOptions { pageBreaks: boolean; withoutEdges: boolean }

export const pdfToWord: ToolLogic<PdfToWordOptions> = {
  manifest: {
    id: 'pdf-to-word', category: 'from-pdf', order: 1, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true,
    step: { makes: 'text' },
  },
  defaults: { pageBreaks: true, withoutEdges: true },
  plan: (input) => planExport(input, { format: 'docx', ...input.options }),
};
