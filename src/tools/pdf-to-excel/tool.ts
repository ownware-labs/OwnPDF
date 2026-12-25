import { planExport, type ToolLogic } from '../../core/tool.ts';
import type { SheetMode } from '../../core/export/xlsx.ts';
import { words } from './words.ts';

export interface PdfToExcelOptions { sheets: SheetMode }

export const pdfToExcel: ToolLogic<PdfToExcelOptions> = {
  manifest: {
    id: 'pdf-to-excel', category: 'from-pdf', order: 2, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true,
    step: { makes: 'sheet', choices: { sheets: ['table', 'one', 'page'] } },
  },
  defaults: { sheets: 'table' },
  plan: (input) => planExport(input, { format: 'xlsx', sheets: input.options.sheets, names: words[input.lang].sheetNames }),
};
