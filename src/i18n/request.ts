import type { PlaceKind } from '../core/marks.ts';
import type { AskWords } from '../core/request/ask.ts';
import type { Lang } from '../core/tool.ts';
import { EDITOR_WORDS } from './editor.ts';

/** The words of the two tools for signature requests. */
export interface RequestWords {
  people: string; name: (n: number) => string; person: (n: number) => string; add: string; remove: (who: string) => string; earlier: (who: string) => string; later: (who: string) => string;
  placesFor: (who: string) => string; how: string; ordered: string; message: string;
  /** Settings of one place. */
  who: string; label: string; labelHint: string; required: string;
  caption: (what: string, who: string) => string;
  limits: string;
  /** For the person who signs. */
  sender: string; youAre: string; signed: (day: string) => string; waits: string; fill: string; clear: string; progress: (done: number, all: number) => string; next: string; sign: string; initial: string; filled: (what: string) => string;
  partly: (signed: number, all: number) => string;
  /** On the home page. */
  asks: string; open: string;
}

export const REQUEST_WORDS: Record<Lang, RequestWords> = {
  en: {
    people: 'People who sign', name: (n) => `Name of person ${n}`, person: (n) => `Person ${n}`, add: 'Add a person', remove: (who) => `Remove: ${who}`, earlier: (who) => `Move earlier: ${who}`, later: (who) => `Move later: ${who}`,
    placesFor: (who) => `Add places for ${who}`, how: 'Choose a person, then a tool above the page, and click where this person must sign.', ordered: 'They sign in this order', message: 'Message (optional)',
    who: 'Who fills it in', label: 'What to write here (optional)', labelHint: 'For example: Job title', required: 'Must be filled in',
    caption: (what, who) => `${what}: ${who}`,
    limits: 'OwnPDF sends nothing. You send the file yourself, and it goes from one person to the next. It does not prove who signed.',
    sender: 'Message from the sender', youAre: 'You are', signed: (day) => `Signed on ${day}`, waits: 'Signs later', fill: 'Click your places on the pages. The date fills itself in.', clear: 'Clear my answers', progress: (done, all) => `${done} of ${all} filled`, next: 'Next place', sign: 'Sign here', initial: 'Initials', filled: (what) => `${what}, filled in. Change it`,
    partly: (signed, all) => `${signed} of ${all}`,
    asks: 'This file asks for signatures.', open: 'Sign this file',
  },
  ms: {
    people: 'Orang yang menandatangani', name: (n) => `Nama orang ${n}`, person: (n) => `Orang ${n}`, add: 'Tambah orang', remove: (who) => `Buang: ${who}`, earlier: (who) => `Alih ke hadapan: ${who}`, later: (who) => `Alih ke belakang: ${who}`,
    placesFor: (who) => `Tambah tempat untuk ${who}`, how: 'Pilih orang, kemudian alat di atas halaman, dan klik di tempat orang itu perlu menandatangani.', ordered: 'Mereka menandatangani mengikut turutan ini', message: 'Mesej (pilihan)',
    who: 'Siapa yang mengisi', label: 'Apa yang perlu ditulis (pilihan)', labelHint: 'Contohnya: Jawatan', required: 'Mesti diisi',
    caption: (what, who) => `${what}: ${who}`,
    limits: 'OwnPDF tidak menghantar apa-apa. Anda menghantar fail itu sendiri, dan fail itu bergerak dari seorang ke seorang. Ia tidak membuktikan siapa yang menandatangani.',
    sender: 'Mesej daripada penghantar', youAre: 'Anda ialah', signed: (day) => `Ditandatangani pada ${day}`, waits: 'Menandatangani kemudian', fill: 'Klik tempat anda pada halaman. Tarikh diisi secara automatik.', clear: 'Kosongkan jawapan saya', progress: (done, all) => `${done} daripada ${all} diisi`, next: 'Tempat seterusnya', sign: 'Tandatangan di sini', initial: 'Parap', filled: (what) => `${what}, sudah diisi. Ubah`,
    partly: (signed, all) => `${signed} daripada ${all}`,
    asks: 'Fail ini meminta tandatangan.', open: 'Tandatangani fail ini',
  },
  zh: {
    people: '签署人', name: (n) => `第 ${n} 位的姓名`, person: (n) => `第 ${n} 位`, add: '添加签署人', remove: (who) => `移除：${who}`, earlier: (who) => `前移：${who}`, later: (who) => `后移：${who}`,
    placesFor: (who) => `为${who}添加位置`, how: '先选择签署人，再选择页面上方的工具，然后点击此人需要签名的位置。', ordered: '按此顺序签署', message: '留言（可选）',
    who: '由谁填写', label: '填写内容说明（可选）', labelHint: '例如：职位', required: '必填',
    caption: (what, who) => `${what}：${who}`,
    limits: 'OwnPDF 不会发送任何内容。请自行发送文件，由签署人依次传递。它不能证明签署人的身份。',
    sender: '发件人留言', youAre: '你是', signed: (day) => `已于 ${day} 签署`, waits: '稍后签署', fill: '点击页面上属于你的位置。日期会自动填写。', clear: '清除我的填写内容', progress: (done, all) => `已填 ${done}，共 ${all}`, next: '下一处', sign: '在此签名', initial: '缩写签名', filled: (what) => `${what}，已填写。点击修改`,
    partly: (signed, all) => `${signed}，共 ${all} 人`,
    asks: '此文件请求签名。', open: '签署此文件',
  },
};

const KINDS: PlaceKind[] = ['signature', 'initials', 'name', 'date', 'text', 'check'];
export const placeName = (lang: Lang, kind: PlaceKind): string => EDITOR_WORDS[lang].tools[`place-${kind}`];
export const askWords = (lang: Lang): AskWords => ({ kinds: Object.fromEntries(KINDS.map((kind) => [kind, placeName(lang, kind)])) as Record<PlaceKind, string>, caption: REQUEST_WORDS[lang].caption, person: REQUEST_WORDS[lang].person });
