import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { pageSize: string; keep: string; a4: string; bookmarks: string; oddStart: string; oddHelp: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Merge', keywords: 'combine join pdf together', start: 'Choose the PDF files and images to join', done: 'Merged', suffix: 'merged',
    action: ({ files }) => (files > 1 ? `Merge ${files} files` : 'Merge files'),
    pageSize: 'Page size', keep: 'Keep each page as it is', a4: 'Fit every page to A4', bookmarks: 'Add a bookmark for each file',
    oddStart: 'Start each file on a right-hand page', oddHelp: 'Adds a blank page where needed, for double-sided printing',
  },
  ms: {
    name: 'Gabung', keywords: 'cantum satukan pdf merge', start: 'Pilih fail PDF dan imej untuk digabungkan', done: 'Digabung', suffix: 'digabung',
    action: ({ files }) => (files > 1 ? `Gabung ${files} fail` : 'Gabung fail'),
    pageSize: 'Saiz halaman', keep: 'Kekalkan setiap halaman', a4: 'Muatkan semua halaman ke A4', bookmarks: 'Tambah penanda buku bagi setiap fail',
    oddStart: 'Mulakan setiap fail di halaman kanan', oddHelp: 'Menambah halaman kosong jika perlu, untuk cetakan dua muka',
  },
  zh: {
    name: '合并', keywords: '拼接 组合 pdf merge', start: '选择要合并的 PDF 文件和图片', done: '已合并', suffix: '合并',
    action: ({ files }) => (files > 1 ? `合并 ${files} 个文件` : '合并文件'),
    pageSize: '页面尺寸', keep: '保持每页原样', a4: '全部调整为 A4', bookmarks: '为每个文件添加书签',
    oddStart: '每个文件从右侧页开始', oddHelp: '需要时加入空白页，适合双面打印',
  },
};
