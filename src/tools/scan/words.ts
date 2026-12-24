import type { ScanLook } from '../../core/scan/looks.ts';
import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { straighten: string; straightenHelp: string; look: string; looks: Record<ScanLook, { text: string; help: string }>; size: string; a4: string; letter: string; fit: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Scan to PDF', keywords: 'camera photo paper document receipt scanner phone webcam', start: 'Take photos of paper pages, or choose photos', done: 'Scanned', suffix: 'scan', action: ({ pages }) => `Scan ${pages} ${pages === 1 ? 'page' : 'pages'}`,
    straighten: 'Find the paper and make it straight', straightenHelp: 'The table around the paper goes away. Turn this off when a part of the page is missing in the result.',
    look: 'Look', looks: {
      colour: { text: 'Clean, with colors', help: 'White paper, no shadow.' }, grey: { text: 'Clean, grey', help: 'White paper, no colors.' },
      black: { text: 'Black and white', help: 'The smallest file. Only for text.' }, photo: { text: 'As in the photo', help: 'For pictures and drawings.' },
    },
    size: 'Page size', a4: 'A4', letter: 'Letter', fit: 'Same as the photo',
  },
  ms: {
    name: 'Imbas kepada PDF', keywords: 'kamera foto kertas dokumen resit pengimbas telefon scan', start: 'Ambil foto halaman kertas, atau pilih foto', done: 'Diimbas', suffix: 'imbasan', action: ({ pages }) => `Imbas ${pages} halaman`,
    straighten: 'Cari kertas dan luruskannya', straightenHelp: 'Meja di sekeliling kertas akan dibuang. Matikan pilihan ini jika sebahagian halaman hilang dalam hasil.',
    look: 'Rupa', looks: {
      colour: { text: 'Bersih, berwarna', help: 'Kertas putih, tanpa bayang.' }, grey: { text: 'Bersih, kelabu', help: 'Kertas putih, tanpa warna.' },
      black: { text: 'Hitam putih', help: 'Fail paling kecil. Untuk teks sahaja.' }, photo: { text: 'Seperti dalam foto', help: 'Untuk gambar dan lukisan.' },
    },
    size: 'Saiz halaman', a4: 'A4', letter: 'Letter', fit: 'Sama seperti foto',
  },
  zh: {
    name: '扫描为 PDF', keywords: '相机 照片 纸张 文件 收据 扫描仪 手机 拍照 scan', start: '拍摄纸质页面，或选择照片', done: '已扫描', suffix: '扫描', action: ({ pages }) => `扫描 ${pages} 页`,
    straighten: '找出纸张并拉直', straightenHelp: '纸张周围的桌面会被去掉。如果结果中缺少页面的一部分，请关闭此选项。',
    look: '效果', looks: {
      colour: { text: '干净，彩色', help: '纸张变白，去除阴影。' }, grey: { text: '干净，灰度', help: '纸张变白，不保留颜色。' },
      black: { text: '黑白', help: '文件最小，只适合文字。' }, photo: { text: '保持照片原样', help: '适合图片和绘画。' },
    },
    size: '页面大小', a4: 'A4', letter: 'Letter', fit: '与照片相同',
  },
};
