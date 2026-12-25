import { planOffice } from '../../core/officeOptions.ts';
import type { ToolLogic } from '../../core/tool.ts';
import type { OfficeSettings } from '../../core/types.ts';

export type WordToPdfOptions = Pick<OfficeSettings, 'bookmarks'>;

export const wordToPdf: ToolLogic<WordToPdfOptions> = {
  manifest: {
    id: 'word-to-pdf', category: 'to-pdf', order: 2, accepts: ['text'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true, needsOffice: true,
    step: { makes: 'pdf', only: 'first' },
  },
  defaults: { bookmarks: true },
  plan: (input) => planOffice(input),
};
