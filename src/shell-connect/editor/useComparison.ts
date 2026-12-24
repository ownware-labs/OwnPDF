import { useEffect, useEffectEvent } from 'react';
import { compareLooks } from '../../core/compare/comparison.ts';
import { comparisonName, currentResult, type CompareOptions } from '../../core/compare/options.ts';
import { Problem } from '../../core/errors.ts';
import type { Area } from '../../core/layout/page.ts';
import type { Pair } from '../../core/compare/pairs.ts';
import { view } from '../../engines/viewClient.ts';
import type { PairProps } from './props.ts';

/** Compares the two files again when a file or the way of comparing changes. The pages are compared one after another, so the pictures on the screen do not wait. */
export function useComparison({ docs, options, set, send }: PairProps<CompareOptions>): void {
  const [old, now] = [docs[0]!, docs[1]!];
  const { mode } = options;
  const isKnown = useEffectEvent(() => currentResult(docs, options) !== null);
  const give = useEffectEvent((patch: Partial<CompareOptions>) => set(patch));
  const fail = useEffectEvent((error: unknown) => send({ type: 'job-failed', code: error instanceof Problem ? error.code : 'job-failed', detail: error instanceof Problem ? error.detail : String(error) }));
  const compare = useEffectEvent(async (isLive: () => boolean) => {
    const of = comparisonName([old, now], mode);
    const words = await view.compare(old.id, now.id);
    if (!isLive() || !words) return;
    if (mode === 'words') return give({ found: { of, result: words }, at: null });
    const pairs = words.pairs.filter((pair) => pair.old !== null && pair.new !== null);
    const found: { pair: Pair; old: Area[]; new: Area[] }[] = [];
    for (const [i, pair] of pairs.entries()) {
      give({ step: { done: i, total: pairs.length } });
      const areas = await view.look(old.id, pair.old!, now.id, pair.new!);
      if (!isLive() || !areas) return;
      found.push({ pair, ...areas });
    }
    give({ found: { of, result: compareLooks(words, old.pages, now.pages, found) }, step: { done: 0, total: 0 }, at: null });
  });
  useEffect(() => {
    if (isKnown()) return;
    let live = true;
    give({ step: { done: 0, total: 0 } });
    compare(() => live).catch((error: unknown) => { if (live) fail(error); });
    return () => { live = false; };
  }, [old.id, now.id, mode]);
}
