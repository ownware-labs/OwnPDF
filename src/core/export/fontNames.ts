/** Finds the name of a font family for Word and PowerPoint from the name in the PDF. */

const STYLE = /[-, ]?(Bold|Italic|Oblique|Regular|Roman|Medium|Light|Thin|Black|Heavy|SemiBold|DemiBold|Semibold|Demi|ExtraBold|Book|Condensed|Obl|It|BdIt|Bd)+(MT|PS)?$/;
/** Standard PDF fonts, free fonts with the same letter widths, and TeX fonts that no office program has. */
const KNOWN: [RegExp, string][] = [
  [/^(arial|helvetica|liberation ?sans|nimbus ?sans)/i, 'Arial'], [/^(times|liberation ?serif|nimbus ?rom|tinos)/i, 'Times New Roman'], [/^(courier|liberation ?mono|nimbus ?mono)/i, 'Courier New'],
  [/^carlito/i, 'Calibri'], [/^caladea/i, 'Cambria'], [/^(cm(r|bx|ti|mi|sl|csc)|sf(rm|bx|ti)|lmroman)\d*/i, 'Times New Roman'], [/^(cmss|sfss|lmsans)/i, 'Arial'], [/^(cmtt|sftt|lmmono)/i, 'Courier New'],
  [/^(noto ?sans ?(hans|sc|cjk)|source ?han ?sans)/i, 'Microsoft YaHei'], [/^(opensymbol|symbol|wingdings|zapfdingbats)/i, 'Arial'],
];

export function familyOf(font: string): string {
  let name = font.replace(/^[A-Z]{6}\+/, '').replace(/,.*$/, '');
  for (let before = ''; before !== name;) [before, name] = [name, name.replace(STYLE, '')];
  name = name.replace(/(PSMT|PS|MT)$/, '');
  const known = KNOWN.find(([pattern]) => pattern.test(name));
  if (known) return known[1];
  // "CIDFont+F1" and "F3" are numbers that a program gave, and no names.
  if (!name || /^(CIDFont|F|T|TT|C\d)[+_]?[A-Z]?\d*$/i.test(name) || /^[A-Z]?\d+$/.test(name)) return 'Arial';
  return name.replaceAll(/([a-z])([A-Z])/g, '$1 $2').replaceAll(/[_-]+/g, ' ').trim();
}
