import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { help: string; allLeft: string; allRight: string; reset: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Rotate', keywords: 'turn sideways upside down landscape portrait', start: 'Choose the PDF files to rotate', done: 'Rotated', suffix: 'rotated', action: () => 'Save rotation',
    help: 'Rotate one file, or open Pages and select a single page to turn it.', allLeft: 'Rotate all left', allRight: 'Rotate all right', reset: 'Undo all rotation',
  },
  ms: {
    name: 'Putar', keywords: 'pusing terbalik melintang rotate', start: 'Pilih fail PDF untuk diputar', done: 'Diputar', suffix: 'diputar', action: () => 'Simpan putaran',
    help: 'Putar satu fail, atau buka Halaman dan pilih satu halaman untuk memutarnya.', allLeft: 'Putar semua ke kiri', allRight: 'Putar semua ke kanan', reset: 'Batalkan semua putaran',
  },
  zh: {
    name: '旋转', keywords: '转动 横向 竖向 rotate', start: '选择要旋转的 PDF 文件', done: '已旋转', suffix: '旋转', action: () => '保存旋转',
    help: '可旋转整个文件，或打开“页面”，点选单页来旋转。', allLeft: '全部向左旋转', allRight: '全部向右旋转', reset: '撤销所有旋转',
  },
};
