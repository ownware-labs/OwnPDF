import type { Lang, ToolWords } from '../../core/tool.ts';
import type { Margin } from './tool.ts';

interface Extra {
  what: string; page: string; pageOf: string; own: string; ownHint: string; margin: string; margins: Record<Margin, string>; facing: string; facingHelp: string; first: string; which: string; onlyNumber: string; ownFormat: string;
}

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Page numbers', keywords: 'number pages footer header count bates', start: 'Choose the PDF files to number', done: 'Page numbers added', suffix: 'numbered', action: () => 'Add page numbers',
    what: 'What to write', onlyNumber: 'Number only', page: 'Page {n}', pageOf: 'Page {n} of {p}', ownFormat: 'My own text', own: 'Your text', ownHint: '{n} is the page number. {p} is the last number.',
    margin: 'Distance from the edge', margins: { small: 'Small', medium: 'Normal', large: 'Large' }, facing: 'Mirror on even pages', facingHelp: 'For a book: the numbers stay on the outer side.', first: 'First number', which: 'Pages with a number',
  },
  ms: {
    name: 'Nombor halaman', keywords: 'nombor halaman kaki pengepala page numbers', start: 'Pilih fail PDF untuk dinomborkan', done: 'Nombor halaman ditambah', suffix: 'bernombor', action: () => 'Tambah nombor halaman',
    what: 'Apa yang ditulis', onlyNumber: 'Nombor sahaja', page: 'Halaman {n}', pageOf: 'Halaman {n} daripada {p}', ownFormat: 'Teks saya sendiri', own: 'Teks anda', ownHint: '{n} ialah nombor halaman. {p} ialah nombor terakhir.',
    margin: 'Jarak dari tepi', margins: { small: 'Kecil', medium: 'Biasa', large: 'Besar' }, facing: 'Cermin pada halaman genap', facingHelp: 'Untuk buku: nombor kekal di sebelah luar.', first: 'Nombor pertama', which: 'Halaman yang bernombor',
  },
  zh: {
    name: '页码', keywords: '编号 页脚 页眉 page numbers', start: '选择要添加页码的 PDF 文件', done: '已添加页码', suffix: '页码', action: () => '添加页码',
    what: '显示内容', onlyNumber: '只有数字', page: '第 {n} 页', pageOf: '第 {n} 页，共 {p} 页', ownFormat: '自定义文字', own: '你的文字', ownHint: '{n} 是页码，{p} 是最后一个页码。',
    margin: '与边缘的距离', margins: { small: '小', medium: '普通', large: '大' }, facing: '偶数页左右对换', facingHelp: '适合装订成书：页码始终在外侧。', first: '起始数字', which: '要加页码的页面',
  },
};
