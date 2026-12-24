import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { kind: string; asText: string; asPicture: string; example: string; share: string; everywhere: string; which: string; layer: string; over: string; under: string; underHelp: string; angles: Record<number, string> }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Watermark', keywords: 'stamp logo draft confidential copy text picture', start: 'Choose the PDF files to mark', done: 'Watermark added', suffix: 'marked', action: () => 'Add watermark',
    kind: 'Watermark', asText: 'Text', asPicture: 'Picture', example: 'For example: Draft', share: 'Width, % of the page', everywhere: 'Repeat nine times on each page', which: 'Pages with a watermark',
    layer: 'Layer', over: 'Over the page', under: 'Under the page', underHelp: 'A scanned page covers it.', angles: { 0: 'Straight', 45: 'Rising, 45°', 90: 'Upward, 90°', 180: 'Upside down', 270: 'Downward, 90°', 315: 'Falling, 45°' },
  },
  ms: {
    name: 'Tera air', keywords: 'cap logo draf sulit salinan watermark', start: 'Pilih fail PDF untuk ditanda', done: 'Tera air ditambah', suffix: 'bertanda', action: () => 'Tambah tera air',
    kind: 'Tera air', asText: 'Teks', asPicture: 'Gambar', example: 'Contohnya: Draf', share: 'Lebar, % daripada halaman', everywhere: 'Ulang sembilan kali pada setiap halaman', which: 'Halaman yang bertera air',
    layer: 'Lapisan', over: 'Di atas halaman', under: 'Di bawah halaman', underHelp: 'Halaman yang diimbas akan menutupnya.', angles: { 0: 'Lurus', 45: 'Menaik, 45°', 90: 'Ke atas, 90°', 180: 'Terbalik', 270: 'Ke bawah, 90°', 315: 'Menurun, 45°' },
  },
  zh: {
    name: '水印', keywords: '图章 标志 草稿 机密 副本 watermark', start: '选择要加水印的 PDF 文件', done: '已添加水印', suffix: '水印', action: () => '添加水印',
    kind: '水印', asText: '文字', asPicture: '图片', example: '例如：草稿', share: '宽度，占页面的百分比', everywhere: '在每页重复九次', which: '要加水印的页面',
    layer: '图层', over: '在页面内容上方', under: '在页面内容下方', underHelp: '扫描的页面会遮住水印。', angles: { 0: '水平', 45: '向上倾斜 45°', 90: '向上 90°', 180: '倒置', 270: '向下 90°', 315: '向下倾斜 45°' },
  },
};
