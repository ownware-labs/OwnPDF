import { planExport, type ToolLogic } from '../../core/tool.ts';

export interface PdfToMarkdownOptions { withoutEdges: boolean }

export const pdfToMarkdown: ToolLogic<PdfToMarkdownOptions> = {
  manifest: {
    id: 'pdf-to-markdown', category: 'from-pdf', order: 7, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true,
    step: { makes: 'text' },
  },
  defaults: { withoutEdges: true },
  plan: (input) => planExport(input, { format: 'md', ...input.options }),
};
