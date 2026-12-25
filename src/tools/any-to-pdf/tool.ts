import { FILE_KINDS } from '../../core/fileKinds.ts';
import { planOffice } from '../../core/officeOptions.ts';
import type { ToolLogic } from '../../core/tool.ts';

/** "joined": one PDF with everything, in the order of the files. */
export interface AnyToPdfOptions { joined: boolean }

export const anyToPdf: ToolLogic<AnyToPdfOptions> = {
  manifest: {
    id: 'any-to-pdf', category: 'to-pdf', order: 6, accepts: FILE_KINDS, maxFiles: null, views: ['files'], pageMode: 'order', writesFile: true, nameable: true, needsOffice: true,
    step: { makes: 'pdf', only: 'first' },
  },
  defaults: { joined: false },
  plan: (input) => planOffice({ ...input, options: {} }, input.options.joined),
};
