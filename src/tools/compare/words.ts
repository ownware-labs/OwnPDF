import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords> = {
  en: { name: 'Compare', keywords: 'difference diff changes versions contract two files old new redline', start: 'Choose the old PDF first, then the new one', done: 'Report written', suffix: 'differences', action: () => 'Write the report' },
  ms: { name: 'Banding', keywords: 'beza perubahan versi kontrak dua fail lama baharu compare', start: 'Pilih PDF lama dahulu, kemudian yang baharu', done: 'Laporan ditulis', suffix: 'perbezaan', action: () => 'Tulis laporan' },
  zh: { name: '比较', keywords: '对比 差异 不同 版本 合同 两个文件 修改 compare', start: '先选择旧 PDF，再选择新 PDF', done: '报告已生成', suffix: '差异', action: () => '生成报告' },
};
