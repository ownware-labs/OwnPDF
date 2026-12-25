import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords> = {
  en: { name: 'Request signatures', keywords: 'sign others people send contract agreement esign signer', start: 'Choose the PDF file that others must sign', done: 'Request ready', suffix: 'to sign', action: () => 'Make the request' },
  ms: { name: 'Minta tandatangan', keywords: 'orang lain hantar kontrak perjanjian sign request', start: 'Pilih fail PDF yang perlu ditandatangani oleh orang lain', done: 'Permintaan sedia', suffix: 'untuk ditandatangani', action: () => 'Buat permintaan' },
  zh: { name: '请求签名', keywords: '他人签署 发送 合同 协议 sign request', start: '选择需要他人签名的 PDF 文件', done: '请求已就绪', suffix: '待签名', action: () => '生成请求' },
};
