import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords & { help: string }> = {
  en: {
    name: 'Sign', keywords: 'signature initials date name contract agreement e-sign', start: 'Choose the PDF file to sign', done: 'Signed', suffix: 'signed', action: () => 'Save the signed file',
    help: 'This is a picture of your signature, the same as on paper. It is not a certificate that proves who signed.',
  },
  ms: {
    name: 'Tandatangan', keywords: 'parap tarikh nama kontrak perjanjian sign', start: 'Pilih fail PDF untuk ditandatangani', done: 'Ditandatangani', suffix: 'ditandatangani', action: () => 'Simpan fail',
    help: 'Ini gambar tandatangan anda, sama seperti di atas kertas. Ini bukan sijil yang membuktikan siapa yang menandatangani.',
  },
  zh: {
    name: '签名', keywords: '签字 缩写 日期 姓名 合同 协议 sign', start: '选择要签名的 PDF 文件', done: '已签名', suffix: '已签名', action: () => '保存已签名的文件',
    help: '这是签名的图像，与在纸上签名相同，并不是证明签署人身份的数字证书。',
  },
};
