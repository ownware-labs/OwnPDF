import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra {
  help: string; certificate: string; choose: string; other: string; own: string; from: (name: string) => string; until: (day: string) => string;
  signed: (count: number) => string; place: string; fresh: string; field: (name: string) => string; shown: string; shownHelp: string; date: string; reason: string; location: string; draw: string; last: string;
}

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Certificate signature', keywords: 'digital signature sign p12 pfx pades seal certificate secure', start: 'Choose the PDF file to sign with a certificate', done: 'Signed', suffix: 'signed', action: () => 'Sign the file',
    help: 'PDF readers show who signed the file, and if somebody changed it after that.', certificate: 'Certificate', choose: 'Choose a certificate', other: 'Choose another one',
    own: 'Made by its owner. Other people see a warning until they trust it.', from: (name) => `From ${name}`, until: (day) => `Valid until ${day}`,
    signed: (count) => (count === 1 ? 'This file already has a signature. It stays valid.' : `This file already has ${count} signatures. They stay valid.`),
    place: 'Where to sign', fresh: 'A new place', field: (name) => `Field “${name}”`, shown: 'Show the signature on a page', shownHelp: 'Without this, readers list it only in their signature panel.',
    date: 'Show the date', reason: 'Reason (optional)', location: 'Place (optional)', draw: 'Drag over the page to draw the box, then move it or change its size.',
    last: 'Sign last. Any other change to the file after this breaks the signature.',
  },
  ms: {
    name: 'Tandatangan sijil', keywords: 'tandatangan digital p12 pfx pades meterai sijil selamat certificate', start: 'Pilih fail PDF untuk ditandatangani dengan sijil', done: 'Ditandatangani', suffix: 'ditandatangani', action: () => 'Tandatangani fail',
    help: 'Pembaca PDF menunjukkan siapa yang menandatangani fail, dan sama ada fail diubah selepas itu.', certificate: 'Sijil', choose: 'Pilih sijil', other: 'Pilih yang lain',
    own: 'Dibuat oleh pemiliknya. Orang lain melihat amaran sehingga mereka mempercayainya.', from: (name) => `Daripada ${name}`, until: (day) => `Sah hingga ${day}`,
    signed: (count) => `Fail ini sudah ada ${count} tandatangan, dan ia kekal sah.`,
    place: 'Tempat tandatangan', fresh: 'Tempat baharu', field: (name) => `Medan “${name}”`, shown: 'Tunjukkan tandatangan pada halaman', shownHelp: 'Tanpa ini, pembaca hanya menyenaraikannya dalam panel tandatangan.',
    date: 'Tunjukkan tarikh', reason: 'Sebab (pilihan)', location: 'Tempat (pilihan)', draw: 'Seret pada halaman untuk melukis kotak, kemudian alihkan atau ubah saiznya.',
    last: 'Tandatangan pada akhir sekali. Sebarang perubahan lain selepas ini merosakkan tandatangan.',
  },
  zh: {
    name: '证书签名', keywords: '数字签名 电子签名 p12 pfx pades 印章 证书 certificate', start: '选择要用证书签名的 PDF 文件', done: '已签名', suffix: '已签名', action: () => '签名',
    help: 'PDF 阅读器会显示签署人，以及签名后文件是否被修改。', certificate: '证书', choose: '选择证书', other: '选择其他证书',
    own: '由所有者自己制作。在他人信任它之前，阅读器会显示警告。', from: (name) => `由 ${name} 颁发`, until: (day) => `有效期至 ${day}`,
    signed: (count) => `此文件已有 ${count} 个签名，它们仍然有效。`,
    place: '签名位置', fresh: '新位置', field: (name) => `签名域“${name}”`, shown: '在页面上显示签名', shownHelp: '如不显示，阅读器只会在签名面板中列出它。',
    date: '显示日期', reason: '原因（可选）', location: '地点（可选）', draw: '在页面上拖动以画出方框，然后可移动或调整大小。',
    last: '请最后再签名。此后对文件的任何其他修改都会使签名失效。',
  },
};
