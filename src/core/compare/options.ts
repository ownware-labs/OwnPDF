import type { Doc } from '../types.ts';
import type { Change, CompareMode, Comparison } from './comparison.ts';

/** The state of the compare tool. */

/** "of" says which files and which way of comparing the result belongs to. The user can change both while the work runs. */
export interface CompareOptions { mode: CompareMode; found: { of: string; result: Comparison } | null; step: { done: number; total: number }; at: number | null; every: boolean }

export const COMPARE_DEFAULTS: CompareOptions = { mode: 'words', found: null, step: { done: 0, total: 0 }, at: null, every: false };

export const comparisonName = (docs: Pick<Doc, 'id'>[], mode: CompareMode): string => [...docs.map((doc) => doc.id), mode].join(' ');

/** The result, when it belongs to the files and the way of comparing that are chosen now. */
export const currentResult = (docs: Pick<Doc, 'id'>[], { mode, found }: CompareOptions): Comparison | null => (found?.of === comparisonName(docs, mode) ? found.result : null);

/** The change after the chosen one, or before it. The first one follows the last one. */
export function nextChange(changes: Pick<Change, 'id'>[], at: number | null, by: -1 | 1): number | null {
  const place = changes.findIndex((change) => change.id === at);
  const next = place < 0 ? (by > 0 ? 0 : changes.length - 1) : (place + by + changes.length) % changes.length;
  return changes[next]?.id ?? null;
}
