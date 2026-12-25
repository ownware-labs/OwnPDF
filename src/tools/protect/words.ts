import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra { ask: string; password: string; repeat: string; keep: string; limit: string; limitHelp: string; owner: string; print: string; copy: string; change: string; weak: string; later: string }

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Protect', keywords: 'password encrypt lock secure permission aes', start: 'Choose the PDF files to protect', done: 'Protected', suffix: 'protected', action: () => 'Protect',
    ask: 'Ask for a password to open the file', password: 'Password', repeat: 'Repeat the password', keep: 'Keep this password in a safe place. Nobody can open the file without it, and OwnPDF does not store it.',
    limit: 'Limit what readers can do', limitHelp: 'An owner password lifts the limits.', owner: 'Owner password', print: 'Allow printing', copy: 'Allow copying text and pictures', change: 'Allow changes',
    weak: 'PDF programs are asked to respect these limits. Some do not.', later: 'OwnPDF never stores a password. You enter it each time you use the workflow.',
  },
  ms: {
    name: 'Lindungi', keywords: 'kata laluan kunci sulit selamat password protect', start: 'Pilih fail PDF untuk dilindungi', done: 'Dilindungi', suffix: 'dilindungi', action: () => 'Lindungi',
    ask: 'Minta kata laluan untuk membuka fail', password: 'Kata laluan', repeat: 'Ulang kata laluan', keep: 'Simpan kata laluan ini di tempat selamat. Tiada sesiapa boleh membuka fail tanpanya, dan OwnPDF tidak menyimpannya.',
    limit: 'Hadkan apa yang pembaca boleh buat', limitHelp: 'Kata laluan pemilik membuang had ini.', owner: 'Kata laluan pemilik', print: 'Benarkan cetakan', copy: 'Benarkan teks dan gambar disalin', change: 'Benarkan perubahan',
    weak: 'Program PDF diminta mematuhi had ini. Ada yang tidak mematuhinya.', later: 'OwnPDF tidak pernah menyimpan kata laluan. Anda memasukkannya setiap kali aliran kerja digunakan.',
  },
  zh: {
    name: '加密保护', keywords: '密码 加密 锁定 安全 权限 protect', start: '选择要保护的 PDF 文件', done: '已保护', suffix: '已加密', action: () => '保护文件',
    ask: '打开文件时要求密码', password: '密码', repeat: '再次输入密码', keep: '请妥善保管密码。没有密码，任何人都无法打开文件，OwnPDF 也不会保存密码。',
    limit: '限制读者的操作', limitHelp: '所有者密码可以解除限制。', owner: '所有者密码', print: '允许打印', copy: '允许复制文字和图片', change: '允许修改',
    weak: 'PDF 程序应当遵守这些限制，但有些程序不会遵守。', later: 'OwnPDF 从不保存密码。每次使用工作流程时，你都需要输入密码。',
  },
};
