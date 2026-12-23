import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra {
  how: string; cuts: string; cutsHelp: string; every: string; ranges: string; size: string; sizeHelp: string;
  everyLabel: string; rangesLabel: string; rangesHint: string; join: string; sizeLabel: string;
}

const files = (n: number) => (n > 1 ? `Split into ${n} files` : 'Split');

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Split', keywords: 'cut separate divide pdf', start: 'Choose the PDF file to split', done: 'Split', suffix: 'split',
    action: ({ outputs }) => files(outputs),
    how: 'How to split', cuts: 'Cut where I choose', cutsHelp: 'Use the cut lines between the pages', every: 'Cut after every few pages', ranges: 'Take page ranges', size: 'Keep each file under a size', sizeHelp: 'The number of files is known at the end',
    everyLabel: 'Pages in each file', rangesLabel: 'Ranges', rangesHint: 'One file for each range, for example 1-3, 4-10', join: 'Put all ranges into one file', sizeLabel: 'Largest size in MB',
  },
  ms: {
    name: 'Pisah', keywords: 'potong asing bahagi pdf split', start: 'Pilih fail PDF untuk dipisahkan', done: 'Dipisah', suffix: 'dipisah',
    action: ({ outputs }) => (outputs > 1 ? `Pisah kepada ${outputs} fail` : 'Pisah'),
    how: 'Cara memisah', cuts: 'Potong di tempat pilihan saya', cutsHelp: 'Guna garis potong di antara halaman', every: 'Potong selepas beberapa halaman', ranges: 'Ambil julat halaman', size: 'Hadkan saiz setiap fail', sizeHelp: 'Bilangan fail diketahui pada akhirnya',
    everyLabel: 'Halaman dalam setiap fail', rangesLabel: 'Julat', rangesHint: 'Satu fail bagi setiap julat, contohnya 1-3, 4-10', join: 'Masukkan semua julat dalam satu fail', sizeLabel: 'Saiz terbesar dalam MB',
  },
  zh: {
    name: '拆分', keywords: '分割 切开 pdf split', start: '选择要拆分的 PDF 文件', done: '已拆分', suffix: '拆分',
    action: ({ outputs }) => (outputs > 1 ? `拆分为 ${outputs} 个文件` : '拆分'),
    how: '拆分方式', cuts: '在我选择的位置拆分', cutsHelp: '使用页面之间的拆分线', every: '每隔几页拆分', ranges: '按页码范围', size: '限制每个文件的大小', sizeHelp: '完成后才知道文件数量',
    everyLabel: '每个文件的页数', rangesLabel: '范围', rangesHint: '每个范围一个文件，例如 1-3, 4-10', join: '把所有范围放入一个文件', sizeLabel: '最大大小（MB）',
  },
};
