import { planOffice } from '../../core/officeOptions.ts';
import type { ToolLogic } from '../../core/tool.ts';
import type { OfficeSettings } from '../../core/types.ts';

export type ExcelToPdfOptions = Pick<OfficeSettings, 'sheets'>;

export const excelToPdf: ToolLogic<ExcelToPdfOptions> = {
  manifest: {
    id: 'excel-to-pdf', category: 'to-pdf', order: 3, accepts: ['sheet'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true, needsOffice: true,
    step: { makes: 'pdf', only: 'first', choices: { sheets: ['print', 'sheet'] } },
  },
  defaults: { sheets: 'print' },
  plan: (input) => planOffice(input),
};
