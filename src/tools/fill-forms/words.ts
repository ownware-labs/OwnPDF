import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords & { lock: string; lockHelp: string; none: string }> = {
  en: {
    name: 'Fill in a form', keywords: 'complete fields answers application tax checkbox', start: 'Choose the PDF form to fill in', done: 'Form filled in', suffix: 'filled', action: () => 'Save the answers',
    lock: 'Make the answers fixed', lockHelp: 'Nobody can change them in a PDF reader.', none: 'This file has no fields. To write on the page anyway, use the Edit tool.',
  },
  ms: {
    name: 'Isi borang', keywords: 'lengkapkan medan jawapan permohonan cukai form', start: 'Pilih borang PDF untuk diisi', done: 'Borang diisi', suffix: 'diisi', action: () => 'Simpan jawapan',
    lock: 'Jadikan jawapan tetap', lockHelp: 'Jawapan tidak boleh diubah dalam pembaca PDF.', none: 'Fail ini tiada medan. Untuk menulis pada halaman, guna alat Edit.',
  },
  zh: {
    name: '填写表单', keywords: '表格 填表 答案 申请 税 form', start: '选择要填写的 PDF 表单', done: '表单已填写', suffix: '已填写', action: () => '保存答案',
    lock: '固定答案', lockHelp: '在 PDF 阅读器中无法再修改。', none: '此文件没有表单域。如果仍要在页面上写字，请使用“编辑”工具。',
  },
};
