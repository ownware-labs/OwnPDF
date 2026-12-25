import type { Lang, ToolWords } from '../../core/tool.ts';

const none = () => '';

export const words: Record<Lang, ToolWords> = {
  en: { name: 'Make a workflow', keywords: 'workflows automate batch chain steps several repeat', start: '', done: '', suffix: '', action: none },
  ms: { name: 'Buat aliran kerja', keywords: 'automatik ulang langkah berturutan workflow', start: '', done: '', suffix: '', action: none },
  zh: { name: '创建工作流程', keywords: '自动化 批量 重复 步骤 工作流 workflow', start: '', done: '', suffix: '', action: none },
};
