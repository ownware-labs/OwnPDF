import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra {
  help: string; blank: string; chosen: string; own: string; restore: string; changed: (texts: number, pages: string) => string; also: string;
}

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Edit text', keywords: 'change existing text rewrite correct typo replace word paragraph font move delete', start: 'Choose the PDF file whose text you want to change', done: 'Edited', suffix: 'edited', action: () => 'Save the changes',
    help: 'Click a text on the page and type. Drag a text to move it.', blank: 'This page has no text that can be changed. A scan is a picture of text.',
    chosen: 'Chosen text', own: 'As in the document', restore: 'Restore this text',
    changed: (texts, pages) => `${texts} ${texts === 1 ? 'text' : 'texts'} changed on page ${pages}`,
    also: 'Lines break again inside the paragraph. The rest of the page stays where it is, so a longer text can cover what is below it.',
  },
  ms: {
    name: 'Edit teks', keywords: 'ubah teks sedia ada betulkan ejaan ganti perkataan perenggan fon alih padam', start: 'Pilih fail PDF yang teksnya mahu diubah', done: 'Diedit', suffix: 'diedit', action: () => 'Simpan perubahan',
    help: 'Klik teks pada halaman dan taip. Seret teks untuk mengalihkannya.', blank: 'Halaman ini tiada teks yang boleh diubah. Imbasan ialah gambar teks.',
    chosen: 'Teks yang dipilih', own: 'Seperti dalam dokumen', restore: 'Pulihkan teks ini',
    changed: (texts, pages) => `${texts} teks diubah pada halaman ${pages}`,
    also: 'Baris disusun semula dalam perenggan. Bahagian lain halaman kekal di tempatnya, jadi teks yang lebih panjang boleh menutup apa yang di bawahnya.',
  },
  zh: {
    name: '编辑文字', keywords: '修改 原有 文字 改错字 替换 段落 字体 移动 删除 edit text', start: '选择要修改文字的 PDF 文件', done: '已编辑', suffix: '已编辑', action: () => '保存更改',
    help: '点击页面上的文字即可输入。拖动文字可以移动它。', blank: '这一页没有可以修改的文字。扫描页上的文字是图片。',
    chosen: '选中的文字', own: '与文档相同', restore: '恢复这段文字',
    changed: (texts, pages) => `已修改 ${texts} 段文字，在第 ${pages} 页`,
    also: '文字会在段落内重新换行。页面的其他内容不会移动，因此变长的文字可能会盖住下方的内容。',
  },
};
