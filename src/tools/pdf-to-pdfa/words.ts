import type { Level } from '../../core/archive/level.ts';
import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { level: string; levels: Record<Level, string>; how: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'PDF to PDF/A', keywords: 'archive long term storage iso 19005 pdfa standard court government', start: 'Choose the PDF files to keep for a long time', done: 'PDF/A ready', suffix: 'PDF-A', action: () => 'Make PDF/A',
    level: 'Level', levels: { '2b': 'For most files. It looks the same for many years.', '2u': 'The same, and all text can be searched and copied.', '3b': 'The same as 2b. Attached files stay inside.' },
    how: 'Form answers and comments become part of the page. Scripts, sounds and videos are taken out.',
  },
  ms: {
    name: 'PDF kepada PDF/A', keywords: 'arkib simpanan jangka panjang iso 19005 pdfa piawaian mahkamah kerajaan archive', start: 'Pilih fail PDF untuk disimpan dalam jangka panjang', done: 'PDF/A sedia', suffix: 'PDF-A', action: () => 'Jadikan PDF/A',
    level: 'Tahap', levels: { '2b': 'Untuk kebanyakan fail. Rupanya kekal sama selama bertahun-tahun.', '2u': 'Sama seperti 2b, dan semua teks boleh dicari dan disalin.', '3b': 'Sama seperti 2b. Fail lampiran kekal di dalamnya.' },
    how: 'Jawapan borang dan komen menjadi sebahagian daripada halaman. Skrip, bunyi dan video dikeluarkan.',
  },
  zh: {
    name: 'PDF 转 PDF/A', keywords: '归档 存档 长期保存 标准 法院 政府 iso 19005 pdfa archive', start: '选择需要长期保存的 PDF 文件', done: 'PDF/A 已生成', suffix: 'PDF-A', action: () => '生成 PDF/A',
    level: '级别', levels: { '2b': '适合大多数文件，多年后外观不变。', '2u': '与 2b 相同，并且所有文字都可搜索和复制。', '3b': '与 2b 相同，并保留附件。' },
    how: '表单内容和批注会成为页面的一部分。脚本、声音和视频会被移除。',
  },
};
