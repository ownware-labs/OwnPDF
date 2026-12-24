import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords> = {
  en: {
    name: 'Web page or e-book', keywords: 'html htm epub book web page site to pdf', start: 'Choose the saved web pages or EPUB books', done: 'PDF made', suffix: '', action: () => 'Make PDF',
  },
  ms: {
    name: 'Halaman web atau e-buku', keywords: 'html htm epub buku laman web to pdf', start: 'Pilih halaman web yang disimpan atau buku EPUB', done: 'PDF dihasilkan', suffix: '', action: () => 'Hasilkan PDF',
  },
  zh: {
    name: '网页或电子书', keywords: 'html htm epub 书 网站 to pdf', start: '选择已保存的网页或 EPUB 电子书', done: 'PDF 已生成', suffix: '', action: () => '生成 PDF',
  },
};
