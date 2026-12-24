import type { FontName } from '../core/marks.ts';

/** The fonts on the screen. The order for each name is the same as in src/engines/fonts.ts, which writes the PDF. */
const CHINESE = '"OwnPDF Han","Noto Sans SC","Microsoft YaHei",sans-serif';
export const FONT_FAMILY: Record<FontName, string> = {
  sans: `Helvetica,Arial,"Liberation Sans",${CHINESE}`,
  serif: `"Times New Roman",Times,"Liberation Serif",${CHINESE}`,
  mono: `"Courier New",Courier,"Liberation Mono",${CHINESE}`,
  hand: `"OwnPDF Hand","OwnPDF Brush","OwnPDF Wide",${CHINESE}`,
  script: `"OwnPDF Script","OwnPDF Brush","OwnPDF Wide",${CHINESE}`,
  brush: `"OwnPDF Brush","OwnPDF Wide",${CHINESE}`,
};
/** The handwriting fonts have one weight. */
export const fontWeight = (font: FontName, bold: boolean): number => (bold && (font === 'sans' || font === 'serif' || font === 'mono') ? 700 : 400);
