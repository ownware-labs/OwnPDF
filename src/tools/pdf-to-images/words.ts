import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { format: string; jpg: string; jpgHelp: string; png: string; pngHelp: string; dpi: string; screen: string; normal: string; print: string; pages: string; pagesHint: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'JPG or PNG', keywords: 'pdf to image picture photo jpeg convert page', start: 'Choose the PDF files to turn into images', done: 'Images made', suffix: 'images',
    action: ({ outputs }) => (outputs ? `Make ${outputs} ${outputs === 1 ? 'image' : 'images'}` : 'Make images'),
    format: 'Format', jpg: 'JPG', jpgHelp: 'Small files, good for photos and scans', png: 'PNG', pngHelp: 'Sharp text and lines, larger files',
    dpi: 'Resolution', screen: '96 dpi, for screens', normal: '150 dpi, for most uses', print: '300 dpi, for printing', pages: 'Pages', pagesHint: 'Leave empty for all pages, or write 1, 5-8',
  },
  ms: {
    name: 'JPG atau PNG', keywords: 'pdf kepada imej gambar foto jpeg tukar halaman', start: 'Pilih fail PDF untuk ditukar kepada imej', done: 'Imej dihasilkan', suffix: 'imej',
    action: ({ outputs }) => (outputs ? `Hasilkan ${outputs} imej` : 'Hasilkan imej'),
    format: 'Format', jpg: 'JPG', jpgHelp: 'Fail kecil, sesuai untuk foto dan imbasan', png: 'PNG', pngHelp: 'Teks dan garisan tajam, fail lebih besar',
    dpi: 'Resolusi', screen: '96 dpi, untuk skrin', normal: '150 dpi, untuk kebanyakan kegunaan', print: '300 dpi, untuk cetakan', pages: 'Halaman', pagesHint: 'Biarkan kosong untuk semua halaman, atau tulis 1, 5-8',
  },
  zh: {
    name: 'JPG 或 PNG', keywords: 'pdf 转图片 照片 jpeg 转换', start: '选择要转为图片的 PDF 文件', done: '图片已生成', suffix: '图片',
    action: ({ outputs }) => (outputs ? `生成 ${outputs} 张图片` : '生成图片'),
    format: '格式', jpg: 'JPG', jpgHelp: '文件小，适合照片和扫描件', png: 'PNG', pngHelp: '文字和线条清晰，文件较大',
    dpi: '分辨率', screen: '96 dpi，用于屏幕', normal: '150 dpi，适合大多数用途', print: '300 dpi，用于打印', pages: '页码', pagesHint: '留空表示全部页面，或输入 1, 5-8',
  },
};
