import { baseName, uniqueNames, withExtension } from '../../core/fileNames.ts';
import { parseRanges, rangesToPages } from '../../core/ranges.ts';
import type { ToolLogic } from '../../core/tool.ts';
import type { ImageFormat } from '../../core/types.ts';

export interface RenderOptions { format: ImageFormat; dpi: number; pages: string }

export const pdfToImages: ToolLogic<RenderOptions> = {
  manifest: {
    id: 'pdf-to-images', category: 'from-pdf', order: 4, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: false,
    step: { makes: 'image', choices: { format: ['jpg', 'png'], dpi: [96, 150, 300] } },
  },
  defaults: { format: 'jpg', dpi: 150, pages: '' },
  plan({ docs, options, suffix }) {
    // The page field is only there for a single file. Page numbers mean nothing across files.
    const some = docs.length === 1 && options.pages.trim() !== '';
    const names = uniqueNames(docs.map((doc) => baseName(doc.name)));
    return {
      kind: 'render', format: options.format, dpi: options.dpi, archive: withExtension(`${names[0]} ${suffix}`, 'zip'),
      files: docs.map((doc, i) => ({
        fileId: doc.id, baseName: names[i]!,
        pages: some ? [...new Set(rangesToPages(parseRanges(options.pages, doc.pages.length)))] : doc.pages.map((_, page) => page + 1),
      })),
    };
  },
};
