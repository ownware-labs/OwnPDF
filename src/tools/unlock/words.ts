import type { Lang, ToolWords } from '../../core/tool.ts';

export const words: Record<Lang, ToolWords & { help: string }> = {
  en: {
    name: 'Unlock', keywords: 'remove password decrypt open permission restriction', start: 'Choose the PDF files with a password', done: 'Unlocked', suffix: 'unlocked', action: () => 'Remove the password',
    help: 'You need the password of the file. OwnPDF does not guess or break passwords. The new file opens without a password and has no limits.',
  },
  ms: {
    name: 'Buka kunci', keywords: 'buang kata laluan nyahsulit had unlock', start: 'Pilih fail PDF yang ada kata laluan', done: 'Kunci dibuka', suffix: 'tanpa kunci', action: () => 'Buang kata laluan',
    help: 'Anda perlu tahu kata laluan fail itu. OwnPDF tidak meneka atau memecahkan kata laluan. Fail baharu dibuka tanpa kata laluan dan tiada had.',
  },
  zh: {
    name: '解除密码', keywords: '移除密码 解锁 解密 限制 unlock', start: '选择有密码的 PDF 文件', done: '已解除密码', suffix: '无密码', action: () => '移除密码',
    help: '你需要知道文件的密码。OwnPDF 不会猜测或破解密码。新文件打开时不需要密码，也没有限制。',
  },
};
