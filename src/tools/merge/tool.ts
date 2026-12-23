import { fileOrder } from '../../core/arrange.ts';
import { Problem } from '../../core/errors.ts';
import { baseName } from '../../core/fileNames.ts';
import { pdfName, toRef, type ToolLogic } from '../../core/tool.ts';
import type { Bookmark, PageRef } from '../../core/types.ts';

export interface MergeOptions { pageSize: 'keep' | 'a4'; bookmarks: boolean; oddStart: boolean }

export const merge: ToolLogic<MergeOptions> = {
  manifest: {
    id: 'merge', category: 'organize', order: 1, accepts: ['pdf', 'image'], maxFiles: null,
    views: ['files', 'pages'], pageMode: 'arrange', writesFile: true, nameable: true,
  },
  defaults: { pageSize: 'keep', bookmarks: true, oddStart: false },
  plan(input) {
    const { docs, items, options } = input;
    if (fileOrder(items).length < 2) throw new Problem('one-more-file');
    const byId = new Map(docs.map((doc) => [doc.id, doc]));
    const seen = new Set<string>();
    const pages: PageRef[] = [];
    const bookmarks: Bookmark[] = [];
    let last = { width: 0, height: 0 };
    for (const item of items) {
      const doc = byId.get(item.fileId)!;
      if (!seen.has(item.fileId)) {
        seen.add(item.fileId);
        // Page 1, 3, 5 are on the right. An even next page needs one blank page first.
        if (options.oddStart && pages.length % 2 === 1) pages.push({ blank: last });
        if (options.bookmarks) bookmarks.push({ title: baseName(doc.name), page: pages.length + 1 });
      }
      pages.push(toRef(item));
      const size = doc.pages[item.page - 1]!;
      last = item.turn % 180 ? { width: size.height, height: size.width } : size;
    }
    const name = pdfName(input);
    return { kind: 'assemble', archive: name, outputs: [{ name, pages, bookmarks, fitA4: options.pageSize === 'a4', keepInfo: false }] };
  },
};
