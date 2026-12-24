import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords> = {
  en: {
    name: 'Edit', keywords: 'add text image picture shape draw highlight comment annotate note arrow write', start: 'Choose the PDF file to write on', done: 'Edited', suffix: 'edited', action: () => 'Save the changes',
  },
  ms: {
    name: 'Edit', keywords: 'tambah teks gambar bentuk lukis serlah komen nota anak panah tulis edit', start: 'Pilih fail PDF untuk ditulis', done: 'Diedit', suffix: 'diedit', action: () => 'Simpan perubahan',
  },
  zh: {
    name: '编辑', keywords: '添加 文字 图片 形状 手绘 高亮 批注 注释 箭头 edit', start: '选择要编辑的 PDF 文件', done: '已编辑', suffix: '已编辑', action: () => '保存更改',
  },
};
