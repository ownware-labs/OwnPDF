import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { layout: string; print: string; printHelp: string; sheet: string; sheetHelp: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Excel to PDF', keywords: 'xls xlsx ods csv tsv numbers spreadsheet table sheet', start: 'Choose the spreadsheets to turn into PDF', done: 'PDF made', suffix: '', action: () => 'Make PDF',
    layout: 'Pages', print: 'As the file prints', printHelp: 'It uses the page breaks and the print areas of the file. A wide sheet goes over several pages.', sheet: 'One page for each sheet', sheetHelp: 'The page becomes as large as the sheet, so nothing is cut.',
  },
  ms: {
    name: 'Excel kepada PDF', keywords: 'xls xlsx ods csv tsv numbers hamparan jadual lembaran excel to pdf', start: 'Pilih hamparan untuk ditukar kepada PDF', done: 'PDF dihasilkan', suffix: '', action: () => 'Hasilkan PDF',
    layout: 'Halaman', print: 'Seperti cetakan fail', printHelp: 'Ia menggunakan pemisah halaman dan kawasan cetak dalam fail. Lembaran yang lebar mengambil beberapa halaman.', sheet: 'Satu halaman bagi setiap lembaran', sheetHelp: 'Halaman menjadi sebesar lembaran, jadi tiada apa yang terpotong.',
  },
  zh: {
    name: 'Excel 转 PDF', keywords: 'xls xlsx ods csv tsv numbers 电子表格 表格 工作表 excel to pdf', start: '选择要转为 PDF 的表格', done: 'PDF 已生成', suffix: '', action: () => '生成 PDF',
    layout: '页面', print: '按文件的打印设置', printHelp: '使用文件中的分页和打印区域。较宽的工作表会分成多页。', sheet: '每个工作表一页', sheetHelp: '页面与工作表一样大，不会裁切内容。',
  },
};
