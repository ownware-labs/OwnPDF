import { chunk, cutGroups } from '../../core/arrange.ts';
import { Problem } from '../../core/errors.ts';
import { baseName, rangeName, uniqueNames, withExtension } from '../../core/fileNames.ts';
import { parseRanges, rangePages } from '../../core/ranges.ts';
import { toRef, type ToolLogic } from '../../core/tool.ts';
import type { OutputDoc, PageItem } from '../../core/types.ts';

export interface SplitOptions { mode: 'cuts' | 'every' | 'ranges' | 'size'; every: number; ranges: string; joinRanges: boolean; sizeMb: number }

/** The files that a split makes, as lists of pages. Null for a split by size, which needs measuring. */
export function splitGroups(items: PageItem[], options: SplitOptions): PageItem[][] | null {
  switch (options.mode) {
    case 'size': return null;
    case 'cuts': return cutGroups(items);
    case 'every':
      if (!Number.isInteger(options.every) || options.every < 1) throw new Problem('bad-number');
      return chunk(items, options.every);
    case 'ranges': {
      const groups = parseRanges(options.ranges, items.length).map((range) => rangePages(range).map((page) => items[page - 1]!));
      return options.joinRanges ? [groups.flat()] : groups;
    }
  }
}

export const split: ToolLogic<SplitOptions> = {
  manifest: {
    id: 'split', category: 'organize', order: 2, accepts: ['pdf'], maxFiles: 1, views: ['pages'], pageMode: 'cut', writesFile: true, nameable: false,
    step: { makes: 'pdf', start: { mode: 'every' }, choices: { mode: ['every', 'ranges', 'size'] }, passes: ['no-cuts'] },
  },
  defaults: { mode: 'cuts', every: 1, ranges: '', joinRanges: false, sizeMb: 5 },
  marks(items, options) {
    const cuts = new Set<string>();
    const left = new Set<string>();
    let groups: PageItem[][] | null = null;
    try {
      groups = splitGroups(items, options);
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
    }
    if (groups) {
      const used = new Set(groups.flat());
      for (const group of groups) if (group[group.length - 1] !== items[items.length - 1]) cuts.add(group[group.length - 1]!.id);
      for (const item of items) if (!used.has(item)) left.add(item.id);
    }
    return { cuts, left, canCut: options.mode === 'cuts' };
  },
  plan({ docs, items, options, suffix }) {
    const doc = docs[0]!;
    const base = baseName(doc.name);
    const archive = withExtension(`${base} ${suffix}`, 'zip');
    const groups = splitGroups(items, options);
    if (!groups) {
      if (!(options.sizeMb > 0)) throw new Problem('bad-number');
      return { kind: 'split-by-size', fileId: doc.id, pageCount: items.length, maxBytes: Math.round(options.sizeMb * 1_000_000), baseName: base, archive };
    }
    if (options.mode !== 'ranges' && groups.length < 2) throw new Problem('no-cuts');
    const names = uniqueNames(groups.map((group) => rangeName(base, group.map((item) => item.page), items.length)));
    const outputs = groups.map((group, i): OutputDoc => ({ name: names[i]!, pages: group.map(toRef), bookmarks: [], fitA4: false, keepInfo: false }));
    return { kind: 'assemble', outputs, archive };
  },
};
