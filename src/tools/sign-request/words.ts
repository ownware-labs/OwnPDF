import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords> = {
  en: { name: 'Sign a request', keywords: 'signature answer received contract agreement', start: 'Choose the PDF file that you received', done: 'Signed', suffix: 'signed', action: () => 'Save the signed file' },
  ms: { name: 'Tandatangani permintaan', keywords: 'tandatangan jawab diterima kontrak perjanjian sign request', start: 'Pilih fail PDF yang anda terima', done: 'Ditandatangani', suffix: 'ditandatangani', action: () => 'Simpan fail' },
  zh: { name: '签署请求', keywords: '签名 收到 合同 协议 sign request', start: '选择你收到的 PDF 文件', done: '已签名', suffix: '已签名', action: () => '保存已签名的文件' },
};
