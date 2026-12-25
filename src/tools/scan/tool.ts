import { withExtension } from '../../core/fileNames.ts';
import type { ScanLook } from '../../core/scan/looks.ts';
import { pdfName, type ToolLogic } from '../../core/tool.ts';
import type { ImageSize } from '../../core/types.ts';

export interface ScanOptions { look: ScanLook; straighten: boolean; size: ImageSize }

export const scan: ToolLogic<ScanOptions> = {
  manifest: { id: 'scan', category: 'to-pdf', order: 7, accepts: ['image'], maxFiles: null, views: ['files'], pageMode: 'arrange', writesFile: true, nameable: true, camera: true, step: { makes: 'pdf', choices: { look: ['photo', 'colour', 'grey', 'black'], size: ['fit', 'a4', 'letter'] } } },
  defaults: { look: 'colour', straighten: true, size: 'a4' },
  plan(input) {
    const { items, options: { look, straighten, size } } = input;
    const name = pdfName(input);
    return { kind: 'scan', look, straighten, layout: { size, orientation: 'auto', margin: 'none' }, archive: withExtension(input.suffix, 'zip'), outputs: [{ name, pages: items.map(({ fileId, page, turn }) => ({ fileId, page, turn })) }] };
  },
};
