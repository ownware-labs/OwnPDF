import type { Lang, ToolWords } from '../../core/tool.ts';

const none = () => '';

export const words: Record<Lang, ToolWords> = {
  en: { name: 'Read', keywords: 'view open print search reader viewer', start: 'Choose the PDF file to read', done: '', suffix: '', action: none },
  ms: { name: 'Baca', keywords: 'lihat buka cetak cari read', start: 'Pilih fail PDF untuk dibaca', done: '', suffix: '', action: none },
  zh: { name: '阅读', keywords: '查看 打开 打印 搜索 read', start: '选择要阅读的 PDF 文件', done: '', suffix: '', action: none },
};
