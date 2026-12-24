import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { how: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Repair PDF', keywords: 'fix damaged broken corrupt recover cannot open error lost pages', start: 'Choose the PDF files to repair', done: 'Repaired', suffix: 'repaired', action: () => 'Repair',
    how: 'OwnPDF looks for every page that is still in the file and writes a new file with them. The result says which pages are lost or not complete.',
  },
  ms: {
    name: 'Baiki PDF', keywords: 'rosak pulih selamatkan tidak boleh dibuka ralat halaman hilang repair', start: 'Pilih fail PDF untuk dibaiki', done: 'Dibaiki', suffix: 'dibaiki', action: () => 'Baiki',
    how: 'OwnPDF mencari setiap halaman yang masih ada di dalam fail dan menulis fail baharu dengannya. Hasilnya menyatakan halaman yang hilang atau tidak lengkap.',
  },
  zh: {
    name: '修复 PDF', keywords: '损坏 恢复 打不开 错误 丢失 页面 repair', start: '选择要修复的 PDF 文件', done: '已修复', suffix: '已修复', action: () => '修复',
    how: 'OwnPDF 会找出文件中仍然存在的每一页，并写入新文件。结果会说明哪些页面已丢失或不完整。',
  },
};
