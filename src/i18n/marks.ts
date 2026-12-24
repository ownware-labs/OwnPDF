import type { Align, FontName } from '../core/marks.ts';
import type { Spot } from '../core/placing.ts';
import type { Lang } from '../core/tool.ts';

/** Words for text, pictures and shapes on a page. Several tools share them. */
export interface MarkWords {
  text: string; font: string; fonts: Record<FontName, string>; bold: string; size: string; color: string; opacity: string; angle: string;
  align: string; aligns: Record<Align, string>; place: string; spots: Record<Spot, string>; pagesHint: string;
  choosePicture: string; otherPicture: string; pictureHelp: string;
}

export const MARK_WORDS: Record<Lang, MarkWords> = {
  en: {
    text: 'Text', font: 'Font', bold: 'Bold', size: 'Letter size', color: 'Color', opacity: 'Strength', angle: 'Angle', align: 'Lines',
    fonts: { sans: 'Plain', serif: 'Book', mono: 'Typewriter', hand: 'Handwriting', script: 'Elegant writing', brush: 'Brush' },
    aligns: { left: 'Left', center: 'Middle', right: 'Right' }, place: 'Place on the page',
    spots: { tl: 'Top left', tc: 'Top middle', tr: 'Top right', ml: 'Middle left', mc: 'Middle', mr: 'Middle right', bl: 'Bottom left', bc: 'Bottom middle', br: 'Bottom right' },
    pagesHint: 'Leave empty for all pages. For example 1, 5-8, 12-', choosePicture: 'Choose a picture', otherPicture: 'Choose another picture', pictureHelp: 'JPG, PNG, WebP, GIF or BMP',
  },
  ms: {
    text: 'Teks', font: 'Fon', bold: 'Tebal', size: 'Saiz huruf', color: 'Warna', opacity: 'Kekuatan', angle: 'Sudut', align: 'Baris',
    fonts: { sans: 'Biasa', serif: 'Buku', mono: 'Mesin taip', hand: 'Tulisan tangan', script: 'Tulisan indah', brush: 'Berus' },
    aligns: { left: 'Kiri', center: 'Tengah', right: 'Kanan' }, place: 'Kedudukan pada halaman',
    spots: { tl: 'Kiri atas', tc: 'Tengah atas', tr: 'Kanan atas', ml: 'Kiri tengah', mc: 'Tengah', mr: 'Kanan tengah', bl: 'Kiri bawah', bc: 'Tengah bawah', br: 'Kanan bawah' },
    pagesHint: 'Biarkan kosong untuk semua halaman. Contohnya 1, 5-8, 12-', choosePicture: 'Pilih gambar', otherPicture: 'Pilih gambar lain', pictureHelp: 'JPG, PNG, WebP, GIF atau BMP',
  },
  zh: {
    text: '文字', font: '字体', bold: '粗体', size: '字号', color: '颜色', opacity: '浓度', angle: '角度', align: '对齐',
    fonts: { sans: '普通', serif: '书籍', mono: '打字机', hand: '手写', script: '花体', brush: '毛笔' },
    aligns: { left: '左', center: '中', right: '右' }, place: '在页面上的位置',
    spots: { tl: '左上', tc: '上中', tr: '右上', ml: '左中', mc: '正中', mr: '右中', bl: '左下', bc: '下中', br: '右下' },
    pagesHint: '留空表示所有页面。例如 1, 5-8, 12-', choosePicture: '选择图片', otherPicture: '选择其他图片', pictureHelp: 'JPG、PNG、WebP、GIF 或 BMP',
  },
};
