import { planOffice } from '../../core/officeOptions.ts';
import type { ToolLogic } from '../../core/tool.ts';
import type { OfficeSettings } from '../../core/types.ts';

export type PowerpointToPdfOptions = Pick<OfficeSettings, 'notes' | 'hiddenSlides'>;

export const powerpointToPdf: ToolLogic<PowerpointToPdfOptions> = {
  manifest: {
    id: 'powerpoint-to-pdf', category: 'to-pdf', order: 4, accepts: ['slides'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true, needsOffice: true,
    step: { makes: 'pdf', only: 'first' },
  },
  defaults: { notes: false, hiddenSlides: false },
  plan: (input) => planOffice(input),
};
