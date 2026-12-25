import { baseName, uniqueNames, withExtension } from '../../core/fileNames.ts';
import type { ToolLogic } from '../../core/tool.ts';

export interface PictureOptions { skipSmall: boolean }

export const extractImages: ToolLogic<PictureOptions> = {
  manifest: {
    id: 'extract-images', category: 'from-pdf', order: 5, accepts: ['pdf'], maxFiles: null, views: ['files'], pageMode: 'show', writesFile: true, nameable: false,
    step: { makes: 'image' },
  },
  defaults: { skipSmall: true },
  plan({ docs, options, suffix }) {
    const names = uniqueNames(docs.map((doc) => baseName(doc.name)));
    return {
      kind: 'extract-images', minSide: options.skipSmall ? 32 : 1, archive: withExtension(`${names[0]} ${suffix}`, 'zip'),
      files: docs.map((doc, i) => ({ fileId: doc.id, baseName: names[i]! })),
    };
  },
};
