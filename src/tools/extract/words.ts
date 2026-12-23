import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { save: string; joined: string; apart: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Extract pages', keywords: 'take pull out save pages', start: 'Choose the PDF file to take pages from', done: 'Extracted', suffix: 'extract',
    action: ({ picked }) => (picked ? `Extract ${picked} ${picked === 1 ? 'page' : 'pages'}` : 'Extract pages'), save: 'Save as', joined: 'One file with all selected pages', apart: 'One file for each page',
  },
  ms: {
    name: 'Ekstrak halaman', keywords: 'ambil keluarkan simpan extract', start: 'Pilih fail PDF untuk diambil halamannya', done: 'Diekstrak', suffix: 'ekstrak',
    action: ({ picked }) => (picked ? `Ekstrak ${picked} halaman` : 'Ekstrak halaman'), save: 'Simpan sebagai', joined: 'Satu fail dengan semua halaman pilihan', apart: 'Satu fail bagi setiap halaman',
  },
  zh: {
    name: '提取页面', keywords: '取出 保存 extract', start: '选择要提取页面的 PDF 文件', done: '已提取', suffix: '提取',
    action: ({ picked }) => (picked ? `提取 ${picked} 页` : '提取页面'), save: '保存为', joined: '一个文件，包含所有选中页面', apart: '每页一个文件',
  },
};
