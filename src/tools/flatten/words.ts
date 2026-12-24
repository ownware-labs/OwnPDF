import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { how: string; marks: string; marksHelp: string; pictures: string; picturesHelp: string; dpi: string; low: string; normal: string; high: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Flatten', keywords: 'form fields comments fixed print lock answers', start: 'Choose the PDF files to flatten', done: 'Flattened', suffix: 'flat', action: () => 'Flatten',
    how: 'What becomes fixed', marks: 'Form answers and comments', marksHelp: 'They become part of the page. Text stays text, and links still work. The words inside sticky notes go away.',
    pictures: 'The whole page', picturesHelp: 'Each page becomes one picture. Nobody can select or search the text.', dpi: 'Sharpness', low: 'Screen, 100 dpi', normal: 'Normal, 150 dpi', high: 'Print, 300 dpi',
  },
  ms: {
    name: 'Ratakan', keywords: 'medan borang komen tetap cetak jawapan flatten', start: 'Pilih fail PDF untuk diratakan', done: 'Diratakan', suffix: 'rata', action: () => 'Ratakan',
    how: 'Apa yang menjadi tetap', marks: 'Jawapan borang dan komen', marksHelp: 'Semuanya menjadi sebahagian daripada halaman. Teks kekal teks dan pautan masih berfungsi. Perkataan di dalam nota lekat akan hilang.',
    pictures: 'Seluruh halaman', picturesHelp: 'Setiap halaman menjadi satu gambar. Teksnya tidak boleh dipilih atau dicari.', dpi: 'Ketajaman', low: 'Skrin, 100 dpi', normal: 'Biasa, 150 dpi', high: 'Cetak, 300 dpi',
  },
  zh: {
    name: '拼合', keywords: '表单 批注 固定 打印 扁平化 flatten', start: '选择要拼合的 PDF 文件', done: '已拼合', suffix: '拼合', action: () => '拼合',
    how: '要固定的内容', marks: '表单答案和批注', marksHelp: '它们会成为页面的一部分。文字仍是文字，链接仍可使用。便签里的文字会消失。',
    pictures: '整个页面', picturesHelp: '每页变成一张图片，文字不能再选择或搜索。', dpi: '清晰度', low: '屏幕，100 dpi', normal: '普通，150 dpi', high: '打印，300 dpi',
  },
};
