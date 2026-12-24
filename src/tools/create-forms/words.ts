import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords> = {
  en: {
    name: 'Create a form', keywords: 'field fillable checkbox dropdown list radio interactive', start: 'Choose the PDF file to turn into a form', done: 'Form created', suffix: 'form', action: () => 'Save the form',
  },
  ms: {
    name: 'Cipta borang', keywords: 'medan boleh isi kotak semak senarai form', start: 'Pilih fail PDF untuk dijadikan borang', done: 'Borang dicipta', suffix: 'borang', action: () => 'Simpan borang',
  },
  zh: {
    name: '创建表单', keywords: '表单域 可填写 复选框 下拉 单选 form', start: '选择要制作成表单的 PDF 文件', done: '表单已创建', suffix: '表单', action: () => '保存表单',
  },
};
