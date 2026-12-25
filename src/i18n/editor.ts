import type { FieldName } from '../core/marks.ts';
import type { SealWords } from '../core/sign/seal.ts';
import type { Lang, MarkTool } from '../core/tool.ts';

/** Words of the editor: the large page, its tools and the settings of one mark. */
export interface EditorWords {
  editor: string; tools: Record<MarkTool, string>; undo: string; redo: string; copy: string; remove: string; page: string;
  /** Shown while a tool is ready. */
  place: string; placeWords: string; marked: string; start: string; selected: string; mark: (kind: string, text: string) => string; writeHere: string;
  line: string; fill: string; fillColor: string; clearWhite: string; removed: string; note: string; noteHelp: string;
  fieldName: string; choices: string; choicesHelp: string; multiline: string; required: string; everyPage: string;
  fieldNames: Record<FieldName, string>; option: string;
  signature: string; initials: string; draw: string; type: string; picture: string; how: string; drawHere: string; yourName: string; clear: string; use: string; again: string; close: string; signPicture: string;
  frame: string; handles: Record<'tl' | 't' | 'tr' | 'l' | 'r' | 'bl' | 'b' | 'br', string>;
  answered: (done: number, all: number) => string; fieldsOn: (pages: string) => string; noAnswer: string;
  /** For a signature with a certificate. "look" stands on the page. */
  seal: { here: string; hand: string; noHand: string; frame: string; field: (name: string) => string; look: SealWords };
}

export const EDITOR_WORDS: Record<Lang, EditorWords> = {
  en: {
    editor: 'Page editor',
    tools: {
      text: 'Text', words: 'Mark text', area: 'Mark area', picture: 'Picture', rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line', arrow: 'Arrow', check: 'Check mark', cross: 'Cross', highlight: 'Highlight', draw: 'Draw', note: 'Comment',
      signature: 'Signature', initials: 'Initials', date: 'Date', 'field-text': 'Text field', 'field-check': 'Check box', 'field-radio': 'Choose one', 'field-choice': 'List',
      'place-signature': 'Signature', 'place-initials': 'Initials', 'place-name': 'Name', 'place-date': 'Date', 'place-text': 'Text', 'place-check': 'Check box',
    },
    undo: 'Undo', redo: 'Redo', copy: 'Duplicate', remove: 'Delete', page: 'Page',
    place: 'Click on the page, or drag to set the size.', placeWords: 'Drag over the text, or click a word.', marked: 'Marked area', start: 'Choose a tool above the page. Select something on the page to move or change it.', selected: 'Selected',
    mark: (kind, text) => (text ? `${kind}: ${text}` : kind), writeHere: 'Write here',
    line: 'Line width', fill: 'Fill the shape', fillColor: 'Fill color', clearWhite: 'Make white see-through', removed: 'Deleted', note: 'Comment text', noteHelp: 'Readers show this text when somebody opens the comment.',
    fieldName: 'Field name', choices: 'Choices', choicesHelp: 'One choice on each line.', multiline: 'Several lines', required: 'Must be filled in', everyPage: 'Put on every page',
    fieldNames: { text: 'Text', check: 'Check', radio: 'Question', choice: 'List' }, option: 'Choice',
    signature: 'Your signature', initials: 'Your initials', how: 'How', draw: 'Draw', type: 'Type', picture: 'Picture', drawHere: 'Draw here with a finger, a pen or the mouse', yourName: 'Your name', clear: 'Clear', use: 'Put on the page', again: 'Use the last one again', close: 'Close',
    signPicture: 'A photo or scan on white paper works best. The white becomes see-through.',
    frame: 'Part to keep', handles: { tl: 'Top left corner', t: 'Top edge', tr: 'Top right corner', l: 'Left edge', r: 'Right edge', bl: 'Bottom left corner', b: 'Bottom edge', br: 'Bottom right corner' },
    answered: (done, all) => `${done} of ${all} fields changed`, fieldsOn: (pages) => `Fields are on page ${pages}.`, noAnswer: 'No answer',
    seal: { here: 'Place it on this page', hand: 'Add handwriting', noHand: 'Remove the handwriting', frame: 'Box for the signature', field: (name) => `Sign in the field “${name}”`, look: { by: 'Digitally signed by', date: 'Date:', reason: 'Reason:', place: 'Place:' } },
  },
  ms: {
    editor: 'Penyunting halaman',
    tools: {
      text: 'Teks', words: 'Tanda teks', area: 'Tanda kawasan', picture: 'Gambar', rect: 'Segi empat', ellipse: 'Elips', line: 'Garisan', arrow: 'Anak panah', check: 'Tanda betul', cross: 'Pangkah', highlight: 'Serlah', draw: 'Lukis', note: 'Komen',
      signature: 'Tandatangan', initials: 'Parap', date: 'Tarikh', 'field-text': 'Medan teks', 'field-check': 'Kotak semak', 'field-radio': 'Pilih satu', 'field-choice': 'Senarai',
      'place-signature': 'Tandatangan', 'place-initials': 'Parap', 'place-name': 'Nama', 'place-date': 'Tarikh', 'place-text': 'Teks', 'place-check': 'Kotak semak',
    },
    undo: 'Buat asal', redo: 'Buat semula', copy: 'Salin', remove: 'Padam', page: 'Halaman',
    place: 'Klik pada halaman, atau seret untuk menetapkan saiz.', placeWords: 'Seret di atas teks, atau klik satu perkataan.', marked: 'Kawasan bertanda', start: 'Pilih alat di atas halaman. Pilih sesuatu pada halaman untuk mengalih atau mengubahnya.', selected: 'Dipilih',
    mark: (kind, text) => (text ? `${kind}: ${text}` : kind), writeHere: 'Tulis di sini',
    line: 'Lebar garisan', fill: 'Isi bentuk', fillColor: 'Warna isian', clearWhite: 'Jadikan warna putih lut sinar', removed: 'Dipadam', note: 'Teks komen', noteHelp: 'Pembaca menunjukkan teks ini apabila komen dibuka.',
    fieldName: 'Nama medan', choices: 'Pilihan', choicesHelp: 'Satu pilihan pada setiap baris.', multiline: 'Beberapa baris', required: 'Mesti diisi', everyPage: 'Letak pada setiap halaman',
    fieldNames: { text: 'Teks', check: 'Semak', radio: 'Soalan', choice: 'Senarai' }, option: 'Pilihan',
    signature: 'Tandatangan anda', initials: 'Parap anda', how: 'Cara', draw: 'Lukis', type: 'Taip', picture: 'Gambar', drawHere: 'Lukis di sini dengan jari, pen atau tetikus', yourName: 'Nama anda', clear: 'Kosongkan', use: 'Letak pada halaman', again: 'Guna yang terakhir sekali lagi', close: 'Tutup',
    signPicture: 'Foto atau imbasan pada kertas putih paling sesuai. Warna putih menjadi lut sinar.',
    frame: 'Bahagian yang disimpan', handles: { tl: 'Sudut kiri atas', t: 'Tepi atas', tr: 'Sudut kanan atas', l: 'Tepi kiri', r: 'Tepi kanan', bl: 'Sudut kiri bawah', b: 'Tepi bawah', br: 'Sudut kanan bawah' },
    answered: (done, all) => `${done} daripada ${all} medan diubah`, fieldsOn: (pages) => `Medan ada pada halaman ${pages}.`, noAnswer: 'Tiada jawapan',
    seal: { here: 'Letak pada halaman ini', hand: 'Tambah tulisan tangan', noHand: 'Buang tulisan tangan', frame: 'Kotak tandatangan', field: (name) => `Tandatangan dalam medan “${name}”`, look: { by: 'Ditandatangani secara digital oleh', date: 'Tarikh:', reason: 'Sebab:', place: 'Tempat:' } },
  },
  zh: {
    editor: '页面编辑器',
    tools: {
      text: '文字', words: '标记文字', area: '标记区域', picture: '图片', rect: '矩形', ellipse: '椭圆', line: '直线', arrow: '箭头', check: '对勾', cross: '叉号', highlight: '高亮', draw: '手绘', note: '批注',
      signature: '签名', initials: '缩写签名', date: '日期', 'field-text': '文本框', 'field-check': '复选框', 'field-radio': '单选组', 'field-choice': '下拉列表',
      'place-signature': '签名', 'place-initials': '缩写签名', 'place-name': '姓名', 'place-date': '日期', 'place-text': '文字', 'place-check': '复选框',
    },
    undo: '撤销', redo: '重做', copy: '复制', remove: '删除', page: '页',
    place: '在页面上点击，或拖动来设定大小。', placeWords: '拖过文字，或点击一个词。', marked: '已标记的区域', start: '在页面上方选择工具。选中页面上的内容即可移动或修改。', selected: '已选中',
    mark: (kind, text) => (text ? `${kind}：${text}` : kind), writeHere: '在此输入',
    line: '线条粗细', fill: '填充形状', fillColor: '填充颜色', clearWhite: '让白色变透明', removed: '已删除', note: '批注文字', noteHelp: '打开批注时，阅读器会显示这段文字。',
    fieldName: '表单域名称', choices: '选项', choicesHelp: '每行一个选项。', multiline: '多行', required: '必填', everyPage: '放到每一页',
    fieldNames: { text: '文本', check: '勾选', radio: '问题', choice: '列表' }, option: '选项',
    signature: '你的签名', initials: '你的缩写签名', how: '方式', draw: '手绘', type: '输入', picture: '图片', drawHere: '用手指、触控笔或鼠标在此书写', yourName: '你的名字', clear: '清除', use: '放到页面上', again: '再次使用上一个', close: '关闭',
    signPicture: '最好使用白纸上的照片或扫描件，白色会变透明。',
    frame: '要保留的部分', handles: { tl: '左上角', t: '上边', tr: '右上角', l: '左边', r: '右边', bl: '左下角', b: '下边', br: '右下角' },
    answered: (done, all) => `已修改 ${done} 个表单域，共 ${all} 个`, fieldsOn: (pages) => `表单域在第 ${pages} 页。`, noAnswer: '未选择',
    seal: { here: '放在此页', hand: '添加手写签名', noHand: '移除手写签名', frame: '签名框', field: (name) => `在签名域“${name}”中签名`, look: { by: '数字签名人：', date: '日期：', reason: '原因：', place: '地点：' } },
  },
};
