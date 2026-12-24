import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { edges: string; edgesHelp: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'PDF to Markdown', keywords: 'md text notes convert headings tables wiki', start: 'Choose the PDF files to turn into Markdown', done: 'Markdown file made', suffix: 'Markdown', action: () => 'Make Markdown file',
    edges: 'Leave out headers and footers', edgesHelp: 'Page numbers and titles that come back on each page.',
  },
  ms: {
    name: 'PDF kepada Markdown', keywords: 'md teks nota tukar tajuk jadual pdf to markdown', start: 'Pilih fail PDF untuk ditukar kepada Markdown', done: 'Fail Markdown dihasilkan', suffix: 'Markdown', action: () => 'Hasilkan fail Markdown',
    edges: 'Tinggalkan pengepala dan pengaki', edgesHelp: 'Nombor halaman dan tajuk yang berulang pada setiap halaman.',
  },
  zh: {
    name: 'PDF 转 Markdown', keywords: 'md 文本 笔记 转换 标题 表格 pdf to markdown', start: '选择要转为 Markdown 的 PDF 文件', done: 'Markdown 文件已生成', suffix: 'Markdown', action: () => '生成 Markdown 文件',
    edges: '去掉页眉和页脚', edgesHelp: '每页重复出现的页码和标题。',
  },
};
