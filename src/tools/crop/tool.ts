import { boxFor, isWhole, type CropOptions } from '../../core/cropping.ts';
import { Problem } from '../../core/errors.ts';
import { pdfName, type ToolLogic } from '../../core/tool.ts';

export const crop: ToolLogic<CropOptions> = {
  manifest: {
    id: 'crop', category: 'organize', order: 7, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'show', writesFile: true, nameable: true, editor: { kind: 'crop' },
  },
  defaults: { page: 1, all: true, box: null, own: {} },
  plan(input) {
    const doc = input.docs[0]!;
    const boxes = doc.pages.map((_, i) => {
      const box = boxFor(input.options, i + 1);
      return box && !isWhole(box) ? box : null;
    });
    if (boxes.every((box) => box === null)) throw new Problem('nothing-cropped');
    return { kind: 'crop', archive: '', outputs: [{ fileId: doc.id, name: pdfName(input), boxes }] };
  },
};
