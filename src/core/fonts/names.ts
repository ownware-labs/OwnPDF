/** The names of Latin letters in fonts, and the letters that they stand for. The order is that of the CFF format, where each name has a number. */

const NAMES = `space exclam quotedbl numbersign dollar percent ampersand quoteright parenleft parenright asterisk plus comma hyphen period slash
zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V W X Y Z
bracketleft backslash bracketright asciicircum underscore quoteleft a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde
exclamdown cent sterling fraction yen florin section currency quotesingle quotedblleft guillemotleft guilsinglleft guilsinglright fi fl endash dagger daggerdbl
periodcentered paragraph bullet quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand questiondown grave acute circumflex tilde macron
breve dotaccent dieresis ring cedilla hungarumlaut ogonek caron emdash AE ordfeminine Lslash Oslash OE ordmasculine ae dotlessi lslash oslash oe germandbls
onesuperior logicalnot mu trademark Eth onehalf plusminus Thorn onequarter divide brokenbar degree thorn threequarters twosuperior registered minus eth multiply
threesuperior copyright Aacute Acircumflex Adieresis Agrave Aring Atilde Ccedilla Eacute Ecircumflex Edieresis Egrave Iacute Icircumflex Idieresis Igrave Ntilde
Oacute Ocircumflex Odieresis Ograve Otilde Scaron Uacute Ucircumflex Udieresis Ugrave Yacute Ydieresis Zcaron aacute acircumflex adieresis agrave aring atilde
ccedilla eacute ecircumflex edieresis egrave iacute icircumflex idieresis igrave ntilde oacute ocircumflex odieresis ograve otilde scaron uacute ucircumflex
udieresis ugrave yacute ydieresis zcaron`.split(/\s+/);
const LETTERS = ' !"#$%&’()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_‘abcdefghijklmnopqrstuvwxyz{|}~¡¢£⁄¥ƒ§¤\'“«‹›ﬁﬂ–†‡·¶•‚„”»…‰¿`´ˆ˜¯˘˙¨˚¸˝˛ˇ—ÆªŁØŒºæıłøœß¹¬µ™Ð½±Þ¼÷¦°þ¾²®−ð×³©ÁÂÄÀÅÃÇÉÊËÈÍÎÏÌÑÓÔÖÒÕŠÚÛÜÙÝŸŽáâäàåãçéêëèíîïìñóôöòõšúûüùýÿž';

/** The name with a number of the CFF format. Numbers from 229 are signs for small capitals and other rare forms. */
export const NOT_DEFINED = '.notdef';
export const LATIN_NAMES: readonly string[] = [NOT_DEFINED, ...NAMES];

const byName = new Map<string, number>(NAMES.map((name, i) => [name, LETTERS.charCodeAt(i)]));
const byLetter = new Map<number, string>(NAMES.map((name, i) => [LETTERS.charCodeAt(i), name]));
byName.set('Euro', 0x20ac).set('nbspace', 0xa0).set('sfthyphen', 0xad);
byLetter.set(0x20ac, 'Euro').set(0xa0, 'space').set(0xad, 'hyphen');

/** The letter for a name. "uni4E2D" and "u1F600" name their letter themselves. */
export function letterOf(name: string): number | null {
  const known = byName.get(name);
  if (known !== undefined) return known;
  const digits = /^(?:uni([\dA-F]{4})|u([\dA-F]{4,6}))$/.exec(name);
  return digits ? parseInt(digits[1] ?? digits[2]!, 16) : null;
}

export type Encoding = (string | null)[];
/** "upper" has the letters for the numbers from 128. Some engines read these two orders with faults, so the lists stand here. */
const order = (upper: string): Encoding => Array.from({ length: 256 }, (_, code) => (code < 32 || code === 127 ? null : (byLetter.get(code < 128 ? code : (upper.charCodeAt(code - 128) || code)) ?? null)));
/** Unused numbers show a bullet in this encoding. */
const WIN = order('€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ').map((name, code) => name ?? (code > 126 ? 'bullet' : null));
/** "?" stands for signs that are not in the encoding of PDF. */
const MAC = order('ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨?ÆØ?±??¥µ?????ªº?æø¿¡¬?ƒ??«»…\u00a0ÀÃÕŒœ–—“”‘’÷?ÿŸ⁄¤‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔ?ÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ')
  .map((name, code) => (code > 127 && name === 'question' ? null : name));
const STANDARD: Encoding = Array.from({ length: 256 }, () => null);
for (const [first, last, number] of [[32, 126, 1], [161, 175, 96], [177, 180, 111], [182, 189, 115], [191, 191, 123], [193, 200, 124], [202, 203, 132], [205, 208, 134], [225, 225, 138], [227, 227, 139], [232, 235, 140], [241, 241, 144], [245, 245, 145], [248, 251, 146]] as const) {
  for (let code = first; code <= last; code += 1) STANDARD[code] = LATIN_NAMES[number + code - first]!;
}

export const ENCODINGS: Record<'/WinAnsiEncoding' | '/MacRomanEncoding' | '/StandardEncoding', Encoding> = { '/WinAnsiEncoding': WIN, '/MacRomanEncoding': MAC, '/StandardEncoding': STANDARD };
