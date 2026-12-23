import type { Lang } from '../core/tool.ts';

interface ReaderWords {
  toolbar: string; previous: string; next: string; page: string; zoomIn: string; zoomOut: string; fitWidth: string; turn: string;
  find: string; findNext: string; findPrevious: string; notFound: string; print: string; noPrint: string; preparing: (page: number) => string;
}

export const READER_WORDS: Record<Lang, ReaderWords> = {
  en: {
    toolbar: 'Reader', previous: 'Previous page', next: 'Next page', page: 'Page', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fitWidth: 'Fit width', turn: 'Rotate the view',
    find: 'Find in this file', findNext: 'Next match', findPrevious: 'Previous match', notFound: 'Not found', print: 'Print', noPrint: 'The owner does not allow printing', preparing: (page) => `Preparing page ${page}`,
  },
  ms: {
    toolbar: 'Pembaca', previous: 'Halaman sebelumnya', next: 'Halaman seterusnya', page: 'Halaman', zoomIn: 'Zum masuk', zoomOut: 'Zum keluar', fitWidth: 'Muatkan lebar', turn: 'Putar paparan',
    find: 'Cari dalam fail ini', findNext: 'Padanan seterusnya', findPrevious: 'Padanan sebelumnya', notFound: 'Tidak ditemui', print: 'Cetak', noPrint: 'Pemilik tidak membenarkan cetakan', preparing: (page) => `Menyediakan halaman ${page}`,
  },
  zh: {
    toolbar: '阅读器', previous: '上一页', next: '下一页', page: '页', zoomIn: '放大', zoomOut: '缩小', fitWidth: '适合宽度', turn: '旋转视图',
    find: '在文件中查找', findNext: '下一个', findPrevious: '上一个', notFound: '未找到', print: '打印', noPrint: '所有者不允许打印', preparing: (page) => `正在准备第 ${page} 页`,
  },
};
