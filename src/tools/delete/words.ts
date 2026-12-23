import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords> = {
  en: {
    name: 'Delete pages', keywords: 'remove erase drop pages', start: 'Choose the PDF file to remove pages from', done: 'Pages deleted', suffix: 'shortened',
    action: ({ picked }) => (picked ? `Delete ${picked} ${picked === 1 ? 'page' : 'pages'}` : 'Delete pages'),
  },
  ms: {
    name: 'Padam halaman', keywords: 'buang hapus delete', start: 'Pilih fail PDF untuk dibuang halamannya', done: 'Halaman dipadam', suffix: 'dipendekkan',
    action: ({ picked }) => (picked ? `Padam ${picked} halaman` : 'Padam halaman'),
  },
  zh: {
    name: '删除页面', keywords: '移除 去掉 delete', start: '选择要删除页面的 PDF 文件', done: '页面已删除', suffix: '删减',
    action: ({ picked }) => (picked ? `删除 ${picked} 页` : '删除页面'),
  },
};
