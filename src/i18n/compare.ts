import type { ReportWords } from '../core/compare/report.ts';
import type { Lang } from '../core/tool.ts';

/** Words of the compare tool, for the screen and for its report. */
export interface CompareWords extends ReportWords {
  toolbar: string; previous: string; next: string; swap: string; beside: string; above: string; close: (side: string) => string; place: (at: number | null, all: number) => string;
  how: string; words: string; wordsHelp: string; look: string; lookHelp: string; every: string; list: string;
  working: string; workingPage: (done: number, total: number) => string; same: Record<'words' | 'look', string>; empty: (side: string, pages: string) => string; emptyHelp: string;
}

export const COMPARE_WORDS: Record<Lang, CompareWords> = {
  en: {
    title: 'Differences between two files', old: 'Old', new: 'New', noPage: 'no page here', count: (count) => (count === 0 ? 'No differences' : count === 1 ? '1 difference' : `${count} differences`),
    kinds: { added: 'Added', removed: 'Removed', changed: 'Changed' }, looks: 'Looks different', page: (pages) => (/^\d+$/.test(pages) ? `page ${pages}` : `pages ${pages}`),
    toolbar: 'Compare', previous: 'Previous difference', next: 'Next difference', swap: 'Swap old and new', beside: 'Side by side', above: 'On top of each other', close: (side) => `Take away the file "${side}"`,
    place: (at, all) => (at === null ? `${all}` : `${at} / ${all}`),
    how: 'What to compare', words: 'The words', wordsHelp: 'Finds new, removed and changed text, also when it moved to another page.', look: 'How the pages look', lookHelp: 'Finds other pictures, colors and lines too. Text that moved also counts.',
    every: 'Also put pages without a difference in the report', list: 'Differences',
    working: 'Comparing the files', workingPage: (done, total) => `Comparing page ${done} of ${total}`, same: { words: 'Both files have the same words.', look: 'The pages of both files look the same.' },
    empty: (side, pages) => `${side}: no text on ${/^\d+$/.test(pages) ? 'page' : 'pages'} ${pages}.`, emptyHelp: 'Words cannot be compared there. Compare how the pages look, or use "Make text searchable" first.',
  },
  ms: {
    title: 'Perbezaan antara dua fail', old: 'Lama', new: 'Baharu', noPage: 'tiada halaman di sini', count: (count) => (count === 0 ? 'Tiada perbezaan' : `${count} perbezaan`),
    kinds: { added: 'Ditambah', removed: 'Dibuang', changed: 'Diubah' }, looks: 'Kelihatan berbeza', page: (pages) => `halaman ${pages}`,
    toolbar: 'Banding', previous: 'Perbezaan sebelumnya', next: 'Perbezaan seterusnya', swap: 'Tukar tempat lama dan baharu', beside: 'Sebelah-menyebelah', above: 'Bertindih', close: (side) => `Keluarkan fail "${side}"`,
    place: (at, all) => (at === null ? `${all}` : `${at} / ${all}`),
    how: 'Apa yang dibandingkan', words: 'Perkataan', wordsHelp: 'Mencari teks yang baharu, dibuang dan diubah, walaupun teks itu berpindah ke halaman lain.', look: 'Rupa halaman', lookHelp: 'Turut mencari gambar, warna dan garisan yang berlainan. Teks yang berpindah juga dikira.',
    every: 'Masukkan juga halaman tanpa perbezaan dalam laporan', list: 'Perbezaan',
    working: 'Membandingkan fail', workingPage: (done, total) => `Membandingkan halaman ${done} daripada ${total}`, same: { words: 'Perkataan dalam kedua-dua fail adalah sama.', look: 'Halaman kedua-dua fail kelihatan sama.' },
    empty: (side, pages) => `${side}: tiada teks pada halaman ${pages}.`, emptyHelp: 'Perkataan tidak dapat dibandingkan di situ. Bandingkan rupa halaman, atau jadikan teks boleh dicari dahulu.',
  },
  zh: {
    title: '两个文件的差异', old: '旧文件', new: '新文件', noPage: '此处没有页面', count: (count) => (count === 0 ? '没有差异' : `${count} 处差异`),
    kinds: { added: '新增', removed: '删除', changed: '修改' }, looks: '外观不同', page: (pages) => `第 ${pages} 页`,
    toolbar: '比较', previous: '上一处差异', next: '下一处差异', swap: '交换新旧文件', beside: '并排显示', above: '重叠显示', close: (side) => `移除“${side}”`,
    place: (at, all) => (at === null ? `${all}` : `${at} / ${all}`),
    how: '比较内容', words: '文字', wordsHelp: '查找新增、删除和修改的文字，文字移到其他页面也能识别。', look: '页面外观', lookHelp: '还能发现不同的图片、颜色和线条。移动过的文字也算差异。',
    every: '报告中也包含没有差异的页面', list: '差异',
    working: '正在比较文件', workingPage: (done, total) => `正在比较第 ${done} 页，共 ${total} 页`, same: { words: '两个文件的文字相同。', look: '两个文件的页面外观相同。' },
    empty: (side, pages) => `${side}：第 ${pages} 页没有文字。`, emptyHelp: '这些页面无法比较文字。请比较页面外观，或先让文字可搜索。',
  },
};
