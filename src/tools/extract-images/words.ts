import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { skip: string; skipHelp: string; help: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Pictures inside it', keywords: 'extract images photos logo save picture', start: 'Choose the PDF files to take pictures from', done: 'Pictures saved', suffix: 'pictures', action: () => 'Save pictures',
    skip: 'Leave out very small pictures', skipHelp: 'Skips icons and lines under 32 pixels', help: 'Each picture is saved once, in its original size. Photos stored as JPG are copied without a change.',
  },
  ms: {
    name: 'Gambar di dalamnya', keywords: 'ekstrak imej foto logo simpan extract images', start: 'Pilih fail PDF untuk diambil gambarnya', done: 'Gambar disimpan', suffix: 'gambar', action: () => 'Simpan gambar',
    skip: 'Abaikan gambar yang sangat kecil', skipHelp: 'Melangkau ikon dan garisan bawah 32 piksel', help: 'Setiap gambar disimpan sekali, dalam saiz asal. Foto JPG disalin tanpa perubahan.',
  },
  zh: {
    name: '其中的图片', keywords: '提取图片 照片 标志 保存 extract images', start: '选择要提取图片的 PDF 文件', done: '图片已保存', suffix: '图片', action: () => '保存图片',
    skip: '忽略很小的图片', skipHelp: '跳过小于 32 像素的图标和线条', help: '每张图片只保存一次，保持原始尺寸。以 JPG 存储的照片会原样复制。',
  },
};
