import type { Lang, ToolWords } from '../../core/tool.ts';

interface Extra {
  help: string; find: string; whole: string; mark: string; searching: string; known: string; email: string; number: string; link: string; page: string;
  found: (places: number, pages: number) => string; none: string; already: (places: number) => string; blind: (pages: number) => string;
  marked: (areas: number, pages: string) => string; box: string; black: string; white: string; bookmarks: string; bookmarksHelp: string; also: string;
}

export const words: Record<Lang, ToolWords & Extra> = {
  en: {
    name: 'Redact', keywords: 'black out remove hide censor private secret personal data delete text', start: 'Choose the PDF file to redact', done: 'Redacted', suffix: 'redacted', action: () => 'Remove what is marked',
    help: 'Drag over the text to remove, or click a word. Click a marked place to select it.', find: 'Find text', whole: 'Whole words only', mark: 'Mark all', searching: 'Searching the pages', known: 'Mark on all pages',
    email: 'E-mail addresses', number: 'Phone, ID and account numbers', link: 'Web addresses', page: 'Mark this whole page',
    found: (places, pages) => `${places} ${places === 1 ? 'place' : 'places'} marked on ${pages} ${pages === 1 ? 'page' : 'pages'}. Look at each one before you continue.`, none: 'Nothing was found.', already: (places) => `${places} ${places === 1 ? 'place was' : 'places were'} marked before.`,
    blind: (pages) => `${pages} ${pages === 1 ? 'page has' : 'pages have'} no text to search, as in a scan. Mark areas on them by hand, or use “Make text searchable” first.`,
    marked: (areas, pages) => `${areas} ${areas === 1 ? 'area' : 'areas'} on page ${pages}`, box: 'Color of the boxes', black: 'Black', white: 'White',
    bookmarks: 'Keep the bookmarks', bookmarksHelp: 'Their titles can hold the words that you remove.',
    also: 'The marked content is deleted, not covered. Comments, hidden text, attached files, scripts and the file information are removed too.',
  },
  ms: {
    name: 'Hitamkan', keywords: 'buang sembunyi tapis sulit rahsia data peribadi padam teks redact', start: 'Pilih fail PDF untuk dihitamkan', done: 'Dihitamkan', suffix: 'dihitamkan', action: () => 'Buang yang ditanda',
    help: 'Seret di atas teks yang perlu dibuang, atau klik satu perkataan. Klik tempat yang ditanda untuk memilihnya.', find: 'Cari teks', whole: 'Perkataan penuh sahaja', mark: 'Tanda semua', searching: 'Mencari dalam halaman', known: 'Tanda pada semua halaman',
    email: 'Alamat e-mel', number: 'Nombor telefon, pengenalan dan akaun', link: 'Alamat web', page: 'Tanda seluruh halaman ini',
    found: (places, pages) => `${places} tempat ditanda pada ${pages} halaman. Semak setiap satu sebelum meneruskan.`, none: 'Tiada apa-apa ditemui.', already: (places) => `${places} tempat sudah ditanda sebelum ini.`,
    blind: (pages) => `${pages} halaman tiada teks untuk dicari, seperti dalam imbasan. Tandakan kawasannya sendiri, atau gunakan “Jadikan teks boleh dicari” dahulu.`,
    marked: (areas, pages) => `${areas} kawasan pada halaman ${pages}`, box: 'Warna kotak', black: 'Hitam', white: 'Putih',
    bookmarks: 'Simpan penanda buku', bookmarksHelp: 'Tajuknya mungkin mengandungi perkataan yang anda buang.',
    also: 'Kandungan yang ditanda dipadam, bukan ditutup. Komen, teks tersembunyi, fail lampiran, skrip dan maklumat fail turut dibuang.',
  },
  zh: {
    name: '涂黑', keywords: '遮盖 删除 隐藏 打码 隐私 机密 个人信息 redact', start: '选择要涂黑的 PDF 文件', done: '已涂黑', suffix: '已涂黑', action: () => '删除标记的内容',
    help: '拖过要删除的文字，或点击一个词。点击已标记的位置即可选中它。', find: '查找文字', whole: '仅匹配整个单词', mark: '全部标记', searching: '正在搜索页面', known: '在所有页面上标记',
    email: '电子邮件地址', number: '电话、证件和账户号码', link: '网址', page: '标记这一整页',
    found: (places, pages) => `已在 ${pages} 页上标记 ${places} 处。继续之前请逐一检查。`, none: '没有找到。', already: (places) => `有 ${places} 处之前已标记。`,
    blind: (pages) => `有 ${pages} 页没有可搜索的文字，例如扫描页。请手动标记区域，或先使用“识别文字”。`,
    marked: (areas, pages) => `已标记 ${areas} 个区域，在第 ${pages} 页`, box: '方框颜色', black: '黑色', white: '白色',
    bookmarks: '保留书签', bookmarksHelp: '书签标题可能含有要删除的文字。',
    also: '标记的内容会被删除，而不只是遮住。批注、隐藏文字、附件、脚本和文件信息也会一并删除。',
  },
};
