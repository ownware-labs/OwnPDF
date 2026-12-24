import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { save: string; apart: string; joined: string; joinedHelp: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Any files', keywords: 'convert everything zip mixed universal batch folder all types to pdf', start: 'Choose files of any type, or a ZIP file', done: 'PDF made', suffix: '', action: () => 'Make PDF',
    save: 'Save as', apart: 'One PDF for each file', joined: 'One PDF with all files', joinedHelp: 'The files keep their order here. Use the arrows to change it.',
  },
  ms: {
    name: 'Apa-apa fail', keywords: 'tukar semua zip campuran universal kelompok folder any to pdf', start: 'Pilih fail apa-apa jenis, atau fail ZIP', done: 'PDF dihasilkan', suffix: '', action: () => 'Hasilkan PDF',
    save: 'Simpan sebagai', apart: 'Satu PDF bagi setiap fail', joined: 'Satu PDF dengan semua fail', joinedHelp: 'Fail mengikut susunan di sini. Guna anak panah untuk mengubahnya.',
  },
  zh: {
    name: '任意文件', keywords: '转换 全部 zip 混合 通用 批量 文件夹 any to pdf', start: '选择任意类型的文件或 ZIP 文件', done: 'PDF 已生成', suffix: '', action: () => '生成 PDF',
    save: '保存为', apart: '每个文件一个 PDF', joined: '所有文件合成一个 PDF', joinedHelp: '按这里的文件顺序合并，可用箭头调整。',
  },
};
