import type { Level } from '../../core/compress.ts';
import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { how: string; levels: Record<Level, { text: string; help: string }>; target: string; targetHelp: string; targetLabel: string; help: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Compress', keywords: 'smaller reduce size shrink email optimize mb kb target', start: 'Choose the PDF files to make smaller', done: 'Compressed', suffix: 'smaller', action: () => 'Compress',
    how: 'How small', levels: {
      light: { text: 'A little', help: 'Pictures stay sharp in print.' }, medium: { text: 'Recommended', help: 'Good on the screen and on most printers.' }, strong: { text: 'As small as possible', help: 'Pictures lose detail that you can see.' },
    },
    target: 'Below a size that I choose', targetHelp: 'For example, a limit for email or an online form.', targetLabel: 'Largest size in MB', help: 'Only pictures change. Text and lines stay sharp.',
  },
  ms: {
    name: 'Mampatkan', keywords: 'kecilkan kurangkan saiz e-mel mb kb compress', start: 'Pilih fail PDF untuk dikecilkan', done: 'Dimampatkan', suffix: 'kecil', action: () => 'Mampatkan',
    how: 'Berapa kecil', levels: {
      light: { text: 'Sedikit', help: 'Gambar kekal tajam semasa dicetak.' }, medium: { text: 'Disyorkan', help: 'Baik pada skrin dan kebanyakan pencetak.' }, strong: { text: 'Sekecil mungkin', help: 'Gambar hilang butiran yang boleh dilihat.' },
    },
    target: 'Di bawah saiz yang saya pilih', targetHelp: 'Contohnya, had untuk e-mel atau borang dalam talian.', targetLabel: 'Saiz terbesar dalam MB', help: 'Hanya gambar berubah. Teks dan garisan kekal tajam.',
  },
  zh: {
    name: '压缩', keywords: '缩小 减小 大小 邮件 优化 compress', start: '选择要缩小的 PDF 文件', done: '已压缩', suffix: '压缩', action: () => '压缩',
    how: '压缩程度', levels: {
      light: { text: '轻度', help: '打印时图片仍然清晰。' }, medium: { text: '推荐', help: '适合屏幕和大多数打印机。' }, strong: { text: '尽量小', help: '图片会明显损失细节。' },
    },
    target: '低于我指定的大小', targetHelp: '例如邮件或网上表单的上限。', targetLabel: '最大大小（MB）', help: '只有图片会改变，文字和线条保持清晰。',
  },
};
