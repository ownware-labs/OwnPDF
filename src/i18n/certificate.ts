import type { Lang } from '../core/tool.ts';

/** Words of the window that opens or makes a certificate. */
export interface CertificateWords {
  title: string; how: string; open: string; openHelp: string; make: string; makeHelp: string; again: (name: string) => string;
  file: string; choose: string; other: string; password: string; newPassword: string; repeat: string; keep: string; name: string; use: string; save: string; busy: string; close: string; forget: string;
}

export const CERTIFICATE_WORDS: Record<Lang, CertificateWords> = {
  en: {
    title: 'Your certificate', how: 'Which one', open: 'Open a certificate file', openHelp: 'Its name ends with .p12 or .pfx. You get it from a certificate authority or from your company.',
    make: 'Make my own', makeHelp: 'It shows that nobody changed the file after you signed. It does not prove your name, because nobody checked it.', again: (name) => `Use ${name} again`,
    file: 'Certificate file', choose: 'Choose file', other: 'Choose another file', password: 'Password of the certificate', newPassword: 'New password', repeat: 'Repeat the password', keep: 'Keep this password. Nobody can find it for you.', name: 'Your name',
    use: 'Use this certificate', save: 'Make and save', busy: 'Working', close: 'Close', forget: 'OwnPDF forgets the certificate and its password when you leave this tool.',
  },
  ms: {
    title: 'Sijil anda', how: 'Yang mana satu', open: 'Buka fail sijil', openHelp: 'Namanya berakhir dengan .p12 atau .pfx. Anda mendapatnya daripada pihak berkuasa sijil atau syarikat anda.',
    make: 'Buat sendiri', makeHelp: 'Ia menunjukkan bahawa tiada sesiapa mengubah fail selepas anda menandatanganinya. Ia tidak membuktikan nama anda, kerana tiada sesiapa menyemaknya.', again: (name) => `Guna ${name} sekali lagi`,
    file: 'Fail sijil', choose: 'Pilih fail', other: 'Pilih fail lain', password: 'Kata laluan sijil', newPassword: 'Kata laluan baharu', repeat: 'Ulang kata laluan', keep: 'Simpan kata laluan ini. Tiada sesiapa dapat mencarinya untuk anda.', name: 'Nama anda',
    use: 'Guna sijil ini', save: 'Buat dan simpan', busy: 'Sedang bekerja', close: 'Tutup', forget: 'OwnPDF melupakan sijil dan kata laluannya apabila anda keluar daripada alat ini.',
  },
  zh: {
    title: '您的证书', how: '使用哪一个', open: '打开证书文件', openHelp: '文件名以 .p12 或 .pfx 结尾，由证书颁发机构或您的公司提供。',
    make: '自己制作', makeHelp: '它能表明签名后文件没有被修改，但不能证明您的姓名，因为没有人核实过。', again: (name) => `再次使用 ${name}`,
    file: '证书文件', choose: '选择文件', other: '选择其他文件', password: '证书的密码', newPassword: '新密码', repeat: '再次输入密码', keep: '请保存好此密码，没有人能帮您找回。', name: '您的姓名',
    use: '使用此证书', save: '制作并保存', busy: '正在处理', close: '关闭', forget: '离开此工具后，OwnPDF 不会保留证书和密码。',
  },
};
