import { planOffice } from '../../core/officeOptions.ts';
import type { ToolLogic } from '../../core/tool.ts';

export const webToPdf: ToolLogic<object> = {
  manifest: {
    id: 'web-to-pdf', category: 'to-pdf', order: 5, accepts: ['web'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true, needsOffice: true,
    step: { makes: 'pdf', only: 'first' },
  },
  defaults: {},
  plan: (input) => planOffice(input),
};
