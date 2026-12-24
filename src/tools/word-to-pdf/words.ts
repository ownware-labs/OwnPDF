import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { bookmarks: string; bookmarksHelp: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Word to PDF', keywords: 'doc docx odt rtf txt text pages document letter writer', start: 'Choose the documents to turn into PDF', done: 'PDF made', suffix: '', action: () => 'Make PDF',
    bookmarks: 'Make bookmarks from the headings', bookmarksHelp: 'Readers show them as a list beside the pages.',
  },
  ms: {
    name: 'Word kepada PDF', keywords: 'doc docx odt rtf txt teks pages dokumen surat word to pdf', start: 'Pilih dokumen untuk ditukar kepada PDF', done: 'PDF dihasilkan', suffix: '', action: () => 'Hasilkan PDF',
    bookmarks: 'Buat penanda buku daripada tajuk', bookmarksHelp: 'Pembaca PDF memaparkannya sebagai senarai di sebelah halaman.',
  },
  zh: {
    name: 'Word 转 PDF', keywords: 'doc docx odt rtf txt 文本 pages 文档 信件 word to pdf', start: '选择要转为 PDF 的文档', done: 'PDF 已生成', suffix: '', action: () => '生成 PDF',
    bookmarks: '用标题生成书签', bookmarksHelp: '阅读器会在页面旁边以列表显示书签。',
  },
};
