import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { help: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Organize pages', keywords: 'reorder sort move arrange duplicate insert', start: 'Choose the files whose pages you want to arrange', done: 'Organized', suffix: 'organized', action: () => 'Save new order',
    help: 'Select pages, then move, rotate, duplicate or remove them. You can also drag a page to a new place.',
  },
  ms: {
    name: 'Susun halaman', keywords: 'atur isih alih salin organize', start: 'Pilih fail yang halamannya mahu disusun', done: 'Disusun', suffix: 'disusun', action: () => 'Simpan susunan baharu',
    help: 'Pilih halaman, kemudian alih, putar, salin atau buang. Anda juga boleh menyeret halaman ke tempat baharu.',
  },
  zh: {
    name: '整理页面', keywords: '排序 移动 重排 复制 organize', start: '选择要整理页面的文件', done: '已整理', suffix: '整理', action: () => '保存新顺序',
    help: '选择页面，然后移动、旋转、复制或移除。也可以把页面拖到新位置。',
  },
};
