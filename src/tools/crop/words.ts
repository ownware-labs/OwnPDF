import type { Margins } from '../../core/cropping.ts';
import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { scope: string; all: string; one: string; cut: string; sides: Record<keyof Margins, string>; reset: string; help: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Crop', keywords: 'cut margins trim edges border size', start: 'Choose the PDF file to crop', done: 'Cropped', suffix: 'cropped', action: () => 'Crop',
    scope: 'Pages to crop', all: 'All pages', one: 'Each page on its own', cut: 'Cut away, in mm', sides: { left: 'Left', top: 'Top', right: 'Right', bottom: 'Bottom' }, reset: 'Undo all cropping',
    help: 'Drag on the page to draw the part to keep. The rest is hidden, but it stays inside the file. To remove private content, use another way.',
  },
  ms: {
    name: 'Pangkas', keywords: 'potong jidar tepi sempadan saiz crop', start: 'Pilih fail PDF untuk dipangkas', done: 'Dipangkas', suffix: 'dipangkas', action: () => 'Pangkas',
    scope: 'Halaman untuk dipangkas', all: 'Semua halaman', one: 'Setiap halaman berasingan', cut: 'Potong, dalam mm', sides: { left: 'Kiri', top: 'Atas', right: 'Kanan', bottom: 'Bawah' }, reset: 'Batalkan semua pangkasan',
    help: 'Seret pada halaman untuk melukis bahagian yang disimpan. Bahagian lain disembunyikan, tetapi masih ada dalam fail. Untuk membuang kandungan sulit, guna cara lain.',
  },
  zh: {
    name: '裁剪', keywords: '边距 裁切 页边 边缘 crop', start: '选择要裁剪的 PDF 文件', done: '已裁剪', suffix: '裁剪', action: () => '裁剪',
    scope: '要裁剪的页面', all: '所有页面', one: '每页单独裁剪', cut: '裁掉的宽度（毫米）', sides: { left: '左', top: '上', right: '右', bottom: '下' }, reset: '撤销所有裁剪',
    help: '在页面上拖动，画出要保留的部分。其余部分会隐藏，但仍留在文件中。要删除私密内容，请用其他方法。',
  },
};
