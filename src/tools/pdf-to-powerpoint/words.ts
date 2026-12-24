import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords & { help: string }> = {
  en: {
    name: 'PDF to PowerPoint', keywords: 'pptx ppt slides presentation convert office impress', start: 'Choose the PDF files to turn into slides', done: 'Slides made', suffix: 'PowerPoint', action: () => 'Make slides',
    help: 'Each page becomes a slide. You can change the text. Everything else on the page is one picture behind it.',
  },
  ms: {
    name: 'PDF kepada PowerPoint', keywords: 'pptx ppt slaid pembentangan tukar office pdf to powerpoint', start: 'Pilih fail PDF untuk ditukar kepada slaid', done: 'Slaid dihasilkan', suffix: 'PowerPoint', action: () => 'Hasilkan slaid',
    help: 'Setiap halaman menjadi satu slaid. Teksnya boleh diubah. Kandungan lain pada halaman menjadi satu gambar di belakangnya.',
  },
  zh: {
    name: 'PDF 转 PowerPoint', keywords: 'pptx ppt 幻灯片 演示文稿 转换 office pdf to powerpoint', start: '选择要转为幻灯片的 PDF 文件', done: '幻灯片已生成', suffix: 'PowerPoint', action: () => '生成幻灯片',
    help: '每页变成一张幻灯片。文字可以修改，页面上的其他内容会合成一张背景图片。',
  },
};
