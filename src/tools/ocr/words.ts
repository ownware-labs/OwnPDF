import type { OcrLanguage } from '../../core/ocr/words.ts';
import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra extends Record<OcrLanguage, string> { languages: string; languagesHelp: string; which: string; scans: string; scansHelp: string; all: string; allHelp: string; turn: string; turnHelp: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Make text searchable', keywords: 'ocr scan recognise recognize read words copy search photo', start: 'Choose the scanned PDF files or photos to read', done: 'Text can be searched now', suffix: 'searchable', action: () => 'Read the text',
    languages: 'Languages in the file', eng: 'English', msa: 'Malay', chi_sim: 'Chinese, simplified', languagesHelp: 'Choose only those that you need. Each one makes the work slower.',
    which: 'Pages to read', scans: 'Pages without text', scansHelp: 'Scans and photos', all: 'All pages', allHelp: 'Also reads the pictures on pages that have text',
    turn: 'Turn pages upright', turnHelp: 'For scans that stand on their side or on their head.',
  },
  ms: {
    name: 'Jadikan teks boleh dicari', keywords: 'ocr imbasan kenal baca perkataan salin cari foto scan', start: 'Pilih fail PDF imbasan atau foto untuk dibaca', done: 'Teks kini boleh dicari', suffix: 'boleh dicari', action: () => 'Baca teks',
    languages: 'Bahasa dalam fail', eng: 'Inggeris', msa: 'Melayu', chi_sim: 'Cina ringkas', languagesHelp: 'Pilih yang diperlukan sahaja. Setiap bahasa tambahan melambatkan kerja.',
    which: 'Halaman untuk dibaca', scans: 'Halaman tanpa teks', scansHelp: 'Imbasan dan foto', all: 'Semua halaman', allHelp: 'Juga membaca gambar pada halaman yang ada teks',
    turn: 'Tegakkan halaman', turnHelp: 'Untuk imbasan yang senget ke sisi atau terbalik.',
  },
  zh: {
    name: '识别文字', keywords: 'ocr 扫描 识别 读取 文字 复制 搜索 照片 scan', start: '选择要识别的扫描版 PDF 或照片', done: '现在可以搜索文字了', suffix: '可搜索', action: () => '识别文字',
    languages: '文件中的语言', eng: '英文', msa: '马来文', chi_sim: '简体中文', languagesHelp: '只选需要的语言。语言越多，速度越慢。',
    which: '要识别的页面', scans: '没有文字的页面', scansHelp: '扫描件和照片', all: '所有页面', allHelp: '也识别有文字的页面上的图片',
    turn: '把页面转正', turnHelp: '用于横放或倒置的扫描件。',
  },
};
