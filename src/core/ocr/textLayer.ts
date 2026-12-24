import { joinWide, type ReadLine } from './words.ts';

/** Writes read text as an invisible layer. Its font has one empty sign, half as wide as it is high. */

const WIDTH = 0.5;
const INVISIBLE = 3;
const n = (value: number): string => String(Math.round(value * 1000) / 1000);
/** The letters as the numbers that the font uses: UTF-16, as in the map below. */
const hex = (text: string): string => Array.from({ length: text.length }, (_, i) => text.charCodeAt(i).toString(16).padStart(4, '0')).join('');

/** The drawing commands for one page. "font" is the name of the font in the page. */
export function layerCommands(lines: ReadLine[], height: number, font: string): string {
  const out = lines.flatMap((line) => {
    const { from, to, size } = line;
    const slope = to[0] === from[0] ? 0 : (to[1] - from[1]) / (to[0] - from[0]);
    const [cos, sin] = [1 / Math.hypot(1, slope), -slope / Math.hypot(1, slope)];
    const words = joinWide(line);
    return words.map(({ text, x, right }, i) => {
      // The word gets exactly the width that it has in the picture. The space after it is part of the text.
      const stretch = ((right - x) / (text.length * WIDTH * size)) * 100;
      const y = height - (from[1] + (x - from[0]) * slope);
      return `/${font} ${n(size)} Tf ${n(stretch)} Tz ${n(cos)} ${n(sin)} ${n(-sin)} ${n(cos)} ${n(x)} ${n(y)} Tm <${hex(text + (i < words.length - 1 ? ' ' : ''))}> Tj`;
    });
  });
  return out.length ? `BT ${INVISIBLE} Tr\n${out.join('\n')}\nET` : '';
}

/** Tells a reader which letter each number stands for: number and letter are the same. */
export const TO_UNICODE = `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <FFFF>
endcodespacerange
1 beginbfrange
<0000> <FFFF> <0000>
endbfrange
endcmap
CMapName currentdict /CMap defineresource pop
end
end
`;
