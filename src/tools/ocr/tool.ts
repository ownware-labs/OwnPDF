import { Problem } from '../../core/errors.ts';
import type { OcrLanguage, OcrPages } from '../../core/ocr/words.ts';
import { defaultName, eachPdfName, type Lang, type ToolLogic } from '../../core/tool.ts';
import { withExtension } from '../../core/fileNames.ts';

/** "languages" is null until the user chooses. Then the language of the page decides. */
export interface OcrOptions { languages: OcrLanguage[] | null; which: OcrPages; turn: boolean }

const USUAL: Record<Lang, OcrLanguage[]> = { en: ['eng'], ms: ['msa', 'eng'], zh: ['chi_sim', 'eng'] };
export const languagesOf = ({ languages }: OcrOptions, lang: Lang): OcrLanguage[] => languages ?? USUAL[lang];

export const ocr: ToolLogic<OcrOptions> = {
  manifest: {
    id: 'ocr', category: 'improve', order: 2, accepts: ['pdf', 'image'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: true,
    step: { makes: 'pdf', choices: { languages: ['eng', 'msa', 'chi_sim'], which: ['scans', 'all'] }, passes: ['has-text', 'nothing-read'] },
  },
  defaults: { languages: null, which: 'scans', turn: true },
  plan(input) {
    const languages = languagesOf(input.options, input.lang);
    if (!languages.length) throw new Problem('pick-language');
    const names = eachPdfName(input);
    return {
      kind: 'ocr', languages, which: input.options.which, turn: input.options.turn, archive: withExtension(defaultName(input.docs, input.suffix), 'zip'),
      outputs: input.docs.map((doc, i) => ({ fileId: doc.id, name: names[i]! })),
    };
  },
};
