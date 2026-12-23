import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra {
  size: string; fit: string; a4: string; letter: string; orientation: string; auto: string; portrait: string; landscape: string;
  margin: string; none: string; small: string; big: string; save: string; joined: string; apart: string;
}

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Images', keywords: 'jpg jpeg png tiff webp gif bmp photo picture scan image to pdf', start: 'Choose the images to turn into PDF', done: 'PDF made', suffix: '', action: () => 'Make PDF',
    size: 'Page size', fit: 'Same as the image', a4: 'A4', letter: 'US Letter', orientation: 'Direction', auto: 'Follow each image', portrait: 'Portrait', landscape: 'Landscape',
    margin: 'Margin', none: 'None', small: '1 cm', big: '2 cm', save: 'Save as', joined: 'One PDF with all images', apart: 'One PDF for each image',
  },
  ms: {
    name: 'Imej', keywords: 'jpg jpeg png tiff webp gif bmp foto gambar imbasan imej kepada pdf', start: 'Pilih imej untuk ditukar kepada PDF', done: 'PDF dihasilkan', suffix: '', action: () => 'Hasilkan PDF',
    size: 'Saiz halaman', fit: 'Sama seperti imej', a4: 'A4', letter: 'US Letter', orientation: 'Arah', auto: 'Ikut setiap imej', portrait: 'Menegak', landscape: 'Melintang',
    margin: 'Jidar', none: 'Tiada', small: '1 cm', big: '2 cm', save: 'Simpan sebagai', joined: 'Satu PDF dengan semua imej', apart: 'Satu PDF bagi setiap imej',
  },
  zh: {
    name: '图片', keywords: 'jpg jpeg png tiff webp gif bmp 照片 相片 扫描 图片转pdf', start: '选择要转为 PDF 的图片', done: 'PDF 已生成', suffix: '', action: () => '生成 PDF',
    size: '页面尺寸', fit: '与图片相同', a4: 'A4', letter: 'US Letter', orientation: '方向', auto: '跟随每张图片', portrait: '纵向', landscape: '横向',
    margin: '页边距', none: '无', small: '1 厘米', big: '2 厘米', save: '保存为', joined: '一个 PDF，包含所有图片', apart: '每张图片一个 PDF',
  },
};
