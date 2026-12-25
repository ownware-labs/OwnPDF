import type { Lang } from '../core/tool.ts';

/** The words of the pages that make and run workflows. */
export interface WorkflowWords {
  title: string; intro: string; isNew: string; isOld: string; empty: string; first: string; firstHelp: string; next: string; noNext: string;
  step: (n: number, tool: string) => string; noSettings: string; pages: string; pagesHint: string; allHint: string; turn: string; right: string; half: string; left: string;
  name: string; example: string; save: string; toList: string;
  create: string; openFile: string; change: string; saveFile: string; remove: string; removed: (name: string) => string; undo: string; about: (action: string, name: string) => string;
  steps: string; run: string; done: string;
}

export const WORKFLOW_WORDS: Record<Lang, WorkflowWords> = {
  en: {
    title: 'Workflows', intro: 'A workflow runs several tools on your files, one after another. It stays in this browser.', isNew: 'New workflow', isOld: 'Change the workflow',
    empty: 'Your steps go here', first: 'Choose the first step', firstHelp: 'Each step works on the files that the step before it made.', next: 'Add the next step', noNext: 'Nothing can come after this step.',
    step: (n, tool) => `Step ${n}: ${tool}`, noSettings: 'This step has no settings.', pages: 'Pages', pagesHint: 'For example 1, 5-8, 12-', allHint: 'Empty means all pages. For example 1, 5-8, 12-', turn: 'Turn', right: 'A quarter to the right', half: 'Upside down', left: 'A quarter to the left',
    name: 'Name of the workflow', example: 'Monthly report', save: 'Save workflow', toList: 'All workflows',
    create: 'New workflow', openFile: 'Open a workflow file', change: 'Change', saveFile: 'Save as a file', remove: 'Delete', removed: (name) => `"${name}" is deleted.`, undo: 'Undo', about: (action, name) => `${action}: ${name}`,
    steps: 'Steps', run: 'Run the workflow', done: 'Workflow finished',
  },
  ms: {
    title: 'Aliran kerja', intro: 'Aliran kerja menjalankan beberapa alat pada fail anda, satu demi satu. Ia disimpan dalam pelayar ini.', isNew: 'Aliran kerja baharu', isOld: 'Ubah aliran kerja',
    empty: 'Langkah anda diletakkan di sini', first: 'Pilih langkah pertama', firstHelp: 'Setiap langkah menggunakan fail yang dibuat oleh langkah sebelumnya.', next: 'Tambah langkah seterusnya', noNext: 'Tiada langkah boleh datang selepas ini.',
    step: (n, tool) => `Langkah ${n}: ${tool}`, noSettings: 'Langkah ini tiada tetapan.', pages: 'Halaman', pagesHint: 'Contohnya 1, 5-8, 12-', allHint: 'Kosong bermaksud semua halaman. Contohnya 1, 5-8, 12-', turn: 'Putaran', right: 'Suku pusingan ke kanan', half: 'Terbalik', left: 'Suku pusingan ke kiri',
    name: 'Nama aliran kerja', example: 'Laporan bulanan', save: 'Simpan aliran kerja', toList: 'Semua aliran kerja',
    create: 'Aliran kerja baharu', openFile: 'Buka fail aliran kerja', change: 'Ubah', saveFile: 'Simpan sebagai fail', remove: 'Padam', removed: (name) => `"${name}" sudah dipadam.`, undo: 'Batalkan', about: (action, name) => `${action}: ${name}`,
    steps: 'Langkah', run: 'Jalankan aliran kerja', done: 'Aliran kerja selesai',
  },
  zh: {
    title: '工作流程', intro: '工作流程会对你的文件依次运行多个工具，并保存在此浏览器中。', isNew: '新建工作流程', isOld: '修改工作流程',
    empty: '步骤会显示在这里', first: '选择第一个步骤', firstHelp: '每个步骤都处理前一个步骤生成的文件。', next: '添加下一个步骤', noNext: '此步骤之后不能再添加步骤。',
    step: (n, tool) => `第 ${n} 步：${tool}`, noSettings: '此步骤没有设置。', pages: '页面', pagesHint: '例如 1, 5-8, 12-', allHint: '留空表示所有页面。例如 1, 5-8, 12-', turn: '旋转', right: '向右 90 度', half: '180 度', left: '向左 90 度',
    name: '工作流程名称', example: '每月报告', save: '保存工作流程', toList: '所有工作流程',
    create: '新建工作流程', openFile: '打开工作流程文件', change: '修改', saveFile: '另存为文件', remove: '删除', removed: (name) => `已删除“${name}”。`, undo: '撤销', about: (action, name) => `${action}：${name}`,
    steps: '步骤', run: '运行工作流程', done: '工作流程已完成',
  },
};
