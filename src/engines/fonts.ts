import fontkit from '@cantoo/fontkit';
import { PDFDocument, StandardFonts, type PDFFont } from '@cantoo/pdf-lib';
import caveatUrl from '@expo-google-fonts/caveat/700Bold/Caveat_700Bold.ttf?url';
import dancingUrl from '@expo-google-fonts/dancing-script/600SemiBold/DancingScript_600SemiBold.ttf?url';
import maShanUrl from '@expo-google-fonts/ma-shan-zheng/400Regular/MaShanZheng_400Regular.ttf?url';
import wideUrl from '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf?url';
import wideBoldUrl from '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf?url';
// The package does not export its font files, so this is a path and not a package name.
import hanUrl from '../../node_modules/@embedpdf/fonts-sc/fonts/NotoSansHans-Regular.otf?url';
import { Problem } from '../core/errors.ts';
import { isWideLetter, missingLetter, needsWideFont } from '../core/letters.ts';
import type { FontName } from '../core/marks.ts';

/** Finds a font for each letter. The order is the same as in the font lists of src/shell/markFonts.ts, which the screen uses. */

const FILES = { caveat: caveatUrl, dancing: dancingUrl, maShan: maShanUrl, wide: wideUrl, wideBold: wideBoldUrl, han: hanUrl };
type FileFont = keyof typeof FILES;
type AnyFont = StandardFonts | FileFont;

const ORDER: Record<FontName, [plain: AnyFont, bold: AnyFont, ...rest: AnyFont[]]> = {
  sans: [StandardFonts.Helvetica, StandardFonts.HelveticaBold],
  serif: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold],
  mono: [StandardFonts.Courier, StandardFonts.CourierBold],
  hand: ['caveat', 'caveat', 'maShan'],
  script: ['dancing', 'dancing', 'maShan'],
  brush: ['maShan', 'maShan'],
};

const isFile = (font: AnyFont): font is FileFont => font in FILES;
const loaded = new Map<FileFont, Promise<ArrayBuffer>>();
function load(font: FileFont): Promise<ArrayBuffer> {
  const known = loaded.get(font);
  if (known) return known;
  const loading = fetch(FILES[font]).then((response) => {
    if (!response.ok) throw new Problem('job-failed', `font ${response.status}`);
    return response.arrayBuffer();
  });
  loaded.set(font, loading);
  return loading;
}

export interface Run { text: string; font: PDFFont }

/**
 * Writes text with the bundled fonts. The font feature "ccmp" is off: it draws a letter such as "ị" as two parts, and then
 * search and copy in the new PDF give "i".
 */
export class Fonts {
  private readonly pdf: PDFDocument;
  /** Takes the place of a letter that no font has. */
  private readonly stand: string | null;
  private readonly ready = new Map<AnyFont, Promise<{ font: PDFFont; letters: Set<number> }>>();

  constructor(pdf: PDFDocument, stand: string | null = null) {
    this.pdf = pdf;
    this.stand = stand;
    pdf.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);
  }

  private get(name: AnyFont): Promise<{ font: PDFFont; letters: Set<number> }> {
    const known = this.ready.get(name);
    if (known) return known;
    const making = (async () => {
      const font = await this.pdf.embedFont(isFile(name) ? await load(name) : name, { subset: true, features: { ccmp: false } });
      const letters = font.getCharacterSet();
      return { font, letters: new Set(name === 'wide' || name === 'wideBold' ? letters.filter(isWideLetter) : letters) };
    })();
    this.ready.set(name, making);
    return making;
  }

  /** Cuts one line into parts that each have one font. A letter that no font has stops the work, because an empty box would be worse. A report of other text uses a sign in its place. */
  async runs(text: string, name: FontName, bold: boolean): Promise<Run[]> {
    const [plain, strong, ...rest] = ORDER[name];
    const lead = bold ? strong : plain;
    const wide = bold ? 'wideBold' : 'wide';
    const line = text.normalize('NFC');
    const toWide = !isFile(lead) && needsWideFont(line, (await this.get(lead)).letters);
    const order: AnyFont[] = toWide ? [wide, ...rest, 'han'] : [lead, ...rest, wide, 'han'];
    const runs: Run[] = [];
    for (let letter of Array.from(line)) {
      const code = letter.codePointAt(0)!;
      let found: PDFFont | null = null;
      for (const candidate of order) {
        const { font, letters } = await this.get(candidate);
        if (letters.has(code)) {
          found = font;
          break;
        }
      }
      if (!found && this.stand) [letter, found] = [this.stand, (await this.get(lead)).font];
      if (!found) throw new Problem('no-letter', letter);
      const last = runs[runs.length - 1];
      if (last?.font === found) last.text += letter;
      else runs.push({ text: letter, font: found });
    }
    return runs;
  }

  /** One font for a whole text, for form fields. They cannot mix fonts. */
  async single(text: string): Promise<PDFFont> {
    let missing: string | null = null;
    for (const candidate of [StandardFonts.Helvetica, 'wide', 'han'] as AnyFont[]) {
      const { font, letters } = await this.get(candidate);
      missing = missingLetter(text, letters);
      if (missing === null) return font;
    }
    throw new Problem('no-letter', missing ?? '');
  }
}

/** The widths of words, as shares of the letter size. */
export async function measureWords(words: { text: string; font: FontName; bold: boolean }[]): Promise<number[]> {
  if (!words.length) return [];
  const fonts = new Fonts(await PDFDocument.create());
  const out: number[] = [];
  for (const { text, font, bold } of words) out.push((await fonts.runs(text, font, bold)).reduce((sum, run) => sum + run.font.widthOfTextAtSize(run.text, 1), 0));
  return out;
}
