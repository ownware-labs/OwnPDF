import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { layout: string; flow: string; flowHelp: string; places: string; placesHelp: string; edges: string; edgesHelp: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'PDF to text', keywords: 'txt plain copy words extract convert', start: 'Choose the PDF files to take the text from', done: 'Text file made', suffix: 'text', action: () => 'Make text file',
    layout: 'Order of the text', flow: 'As you read it', flowHelp: 'Whole paragraphs, column after column', places: 'As it stands on the page', placesHelp: 'Spaces keep each line in its place',
    edges: 'Leave out headers and footers', edgesHelp: 'Page numbers and titles that come back on each page.',
  },
  ms: {
    name: 'PDF kepada teks', keywords: 'txt biasa salin perkataan tukar pdf to text', start: 'Pilih fail PDF untuk diambil teksnya', done: 'Fail teks dihasilkan', suffix: 'teks', action: () => 'Hasilkan fail teks',
    layout: 'Susunan teks', flow: 'Seperti dibaca', flowHelp: 'Perenggan penuh, lajur demi lajur', places: 'Seperti pada halaman', placesHelp: 'Ruang kosong mengekalkan tempat setiap baris',
    edges: 'Tinggalkan pengepala dan pengaki', edgesHelp: 'Nombor halaman dan tajuk yang berulang pada setiap halaman.',
  },
  zh: {
    name: 'PDF 转文本', keywords: 'txt 纯文本 复制 文字 提取 转换 pdf to text', start: '选择要提取文字的 PDF 文件', done: '文本文件已生成', suffix: '文本', action: () => '生成文本文件',
    layout: '文字顺序', flow: '按阅读顺序', flowHelp: '保持完整段落，逐栏排列', places: '按页面位置', placesHelp: '用空格保持每行的位置',
    edges: '去掉页眉和页脚', edgesHelp: '每页重复出现的页码和标题。',
  },
};
