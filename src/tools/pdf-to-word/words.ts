import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { breaks: string; breaksHelp: string; edges: string; edgesHelp: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'PDF to Word', keywords: 'docx doc convert edit document office writer', start: 'Choose the PDF files to turn into Word documents', done: 'Word document made', suffix: 'Word', action: () => 'Make Word document',
    breaks: 'Start a new page where the PDF does', breaksHelp: 'Turn this off to let the text run on without gaps.',
    edges: 'Leave out headers and footers', edgesHelp: 'Page numbers and titles that come back on each page.',
  },
  ms: {
    name: 'PDF kepada Word', keywords: 'docx doc tukar sunting dokumen office pdf to word', start: 'Pilih fail PDF untuk ditukar kepada dokumen Word', done: 'Dokumen Word dihasilkan', suffix: 'Word', action: () => 'Hasilkan dokumen Word',
    breaks: 'Mulakan halaman baharu seperti dalam PDF', breaksHelp: 'Matikan supaya teks bersambung tanpa ruang kosong.',
    edges: 'Tinggalkan pengepala dan pengaki', edgesHelp: 'Nombor halaman dan tajuk yang berulang pada setiap halaman.',
  },
  zh: {
    name: 'PDF 转 Word', keywords: 'docx doc 转换 编辑 文档 office pdf to word', start: '选择要转为 Word 文档的 PDF 文件', done: 'Word 文档已生成', suffix: 'Word', action: () => '生成 Word 文档',
    breaks: '按 PDF 的位置分页', breaksHelp: '关闭后，文字会连续排列，不留空白。',
    edges: '去掉页眉和页脚', edgesHelp: '每页重复出现的页码和标题。',
  },
};
