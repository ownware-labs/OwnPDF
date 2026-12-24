import type { SheetNames } from '../../core/export/xlsx.ts';
import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { sheets: string; table: string; tableHelp: string; one: string; oneHelp: string; page: string; pageHelp: string; sheetNames: SheetNames }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'PDF to Excel', keywords: 'xlsx xls csv table spreadsheet sheet convert numbers office', start: 'Choose the PDF files with tables', done: 'Excel file made', suffix: 'Excel', action: () => 'Make Excel file',
    sheets: 'What to put in the file', table: 'Each table on its own sheet', tableHelp: 'Text outside the tables is left out', one: 'All tables on one sheet', oneHelp: 'With an empty row between them', page: 'The whole text of each page', pageHelp: 'One sheet for each page',
    sheetNames: { table: 'Table', page: 'Page', one: 'Tables' },
  },
  ms: {
    name: 'PDF kepada Excel', keywords: 'xlsx xls csv jadual hamparan helaian tukar nombor office pdf to excel', start: 'Pilih fail PDF yang mengandungi jadual', done: 'Fail Excel dihasilkan', suffix: 'Excel', action: () => 'Hasilkan fail Excel',
    sheets: 'Kandungan fail', table: 'Setiap jadual pada helaian sendiri', tableHelp: 'Teks di luar jadual ditinggalkan', one: 'Semua jadual pada satu helaian', oneHelp: 'Dengan satu baris kosong di antaranya', page: 'Seluruh teks setiap halaman', pageHelp: 'Satu helaian untuk setiap halaman',
    sheetNames: { table: 'Jadual', page: 'Halaman', one: 'Jadual' },
  },
  zh: {
    name: 'PDF 转 Excel', keywords: 'xlsx xls csv 表格 工作表 转换 数字 office pdf to excel', start: '选择含有表格的 PDF 文件', done: 'Excel 文件已生成', suffix: 'Excel', action: () => '生成 Excel 文件',
    sheets: '文件内容', table: '每个表格一张工作表', tableHelp: '不包括表格以外的文字', one: '所有表格放在一张工作表', oneHelp: '表格之间留一个空行', page: '每页的全部文字', pageHelp: '每页一张工作表',
    sheetNames: { table: '表格', page: '页面', one: '表格' },
  },
};
