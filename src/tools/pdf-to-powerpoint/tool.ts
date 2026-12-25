import { planExport, type ToolLogic } from '../../core/tool.ts';

export const pdfToPowerpoint: ToolLogic<object> = {
  manifest: {
    id: 'pdf-to-powerpoint', category: 'from-pdf', order: 3, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true,
    step: { makes: 'slides' },
  },
  defaults: {},
  plan: (input) => planExport(input, { format: 'pptx' }),
};
