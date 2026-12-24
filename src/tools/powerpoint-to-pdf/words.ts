import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { notes: string; notesHelp: string; hidden: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'PowerPoint to PDF', keywords: 'ppt pptx pps odp keynote slides presentation deck', start: 'Choose the presentations to turn into PDF', done: 'PDF made', suffix: '', action: () => 'Make PDF',
    notes: 'Add the speaker notes', notesHelp: 'The pages with the notes come after the slides.', hidden: 'Include hidden slides',
  },
  ms: {
    name: 'PowerPoint kepada PDF', keywords: 'ppt pptx pps odp keynote slaid pembentangan powerpoint to pdf', start: 'Pilih pembentangan untuk ditukar kepada PDF', done: 'PDF dihasilkan', suffix: '', action: () => 'Hasilkan PDF',
    notes: 'Tambah nota penceramah', notesHelp: 'Halaman nota diletakkan selepas slaid.', hidden: 'Sertakan slaid tersembunyi',
  },
  zh: {
    name: 'PowerPoint 转 PDF', keywords: 'ppt pptx pps odp keynote 幻灯片 演示文稿 powerpoint to pdf', start: '选择要转为 PDF 的演示文稿', done: 'PDF 已生成', suffix: '', action: () => '生成 PDF',
    notes: '加入演讲者备注', notesHelp: '备注页放在幻灯片之后。', hidden: '包含隐藏的幻灯片',
  },
};
