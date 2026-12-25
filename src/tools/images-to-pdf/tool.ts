import { baseName, uniqueNames, withExtension } from '../../core/fileNames.ts';
import { fileOrder } from '../../core/arrange.ts';
import { itemsOf, pdfName, type ToolLogic } from '../../core/tool.ts';
import type { ImageLayout, ImagePage, PageItem } from '../../core/types.ts';

export interface ImagesOptions extends ImageLayout { joined: boolean }

const toPage = (item: PageItem): ImagePage => ({ fileId: item.fileId, page: item.page, turn: item.turn });

export const imagesToPdf: ToolLogic<ImagesOptions> = {
  manifest: {
    id: 'images-to-pdf', category: 'to-pdf', order: 1, accepts: ['image'], maxFiles: null, views: ['files'], pageMode: 'arrange', writesFile: true, nameable: true,
    step: { makes: 'pdf', choices: { size: ['fit', 'a4', 'letter'], orientation: ['auto', 'portrait', 'landscape'], margin: ['none', 'small', 'big'] } },
  },
  defaults: { size: 'fit', orientation: 'auto', margin: 'none', joined: true },
  plan(input) {
    const { docs, items, options, suffix } = input;
    const layout: ImageLayout = { size: options.size, orientation: options.orientation, margin: options.margin };
    if (options.joined) {
      const name = pdfName(input);
      return { kind: 'images-to-pdf', layout, archive: name, outputs: [{ name, pages: items.map(toPage) }] };
    }
    const order = fileOrder(items);
    const names = uniqueNames(order.map((id) => withExtension(baseName(docs.find((doc) => doc.id === id)!.name), 'pdf')));
    return {
      kind: 'images-to-pdf', layout, archive: withExtension(suffix || 'images', 'zip'),
      outputs: order.map((id, i) => ({ name: names[i]!, pages: itemsOf(items, id).map(toPage) })),
    };
  },
};
