import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Change } from '../../core/compare/comparison.ts';
import { currentResult, type CompareOptions } from '../../core/compare/options.ts';
import type { Pair } from '../../core/compare/pairs.ts';
import type { Lang } from '../../core/tool.ts';
import type { Doc } from '../../core/types.ts';
import { COMPARE_WORDS } from '../../i18n/compare.ts';
import { ChangeMarks, CompareBar, CompareNames, ComparePage } from '../../shell/CompareSheets.tsx';
import { PageThumb } from '../PageThumb.tsx';
import type { PairProps } from './props.ts';
import { useComparison } from './useComparison.ts';

const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3, 4];
const LARGEST = 2;
const GAP = 12;
const NO_CHANGES: Change[] = [];

/** Holds the pictures of a row only while it is near the screen. A long file would fill the memory. */
function Near({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setNear(entry!.isIntersecting), { rootMargin: '600px' });
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, []);
  return <div ref={box} className="near">{near && children}</div>;
}

const Row = memo(function Row({ lang, old, now, pair, changes, at, above, scale, onPick }: {
  lang: Lang; old: Doc; now: Doc; pair: Pair; changes: Change[]; at: number | null; above: boolean; scale: number; onPick: (id: number) => void;
}) {
  const t = COMPARE_WORDS[lang];
  const pages = { old: pair.old, new: pair.new };
  const sizes = { old: pair.old === null ? null : old.pages[pair.old - 1]!, new: pair.new === null ? null : now.pages[pair.new - 1]! };
  const own = { old: old.id, new: now.id };
  const picture = (side: 'old' | 'new') => <PageThumb fileId={own[side]} page={pages[side]!} width={sizes[side]!.width * scale} />;
  const title = (side: 'old' | 'new') => `${t[side]}, ${pages[side] === null ? t.noPage : t.page(`${pages[side]}`)}`;
  if (above) {
    const [a, b] = [sizes.old ?? sizes.new!, sizes.new ?? sizes.old!];
    const size = { width: Math.max(a.width, b.width), height: Math.max(a.height, b.height) };
    const place = (part: typeof a) => ({ width: part.width * scale, height: part.height * scale });
    return (
      <div className="compare-row one">
        <ComparePage size={size} scale={scale} title={`${title('old')} / ${title('new')}`}>
          <Near>
            {sizes.old && <div className="layer old" style={place(sizes.old)}>{picture('old')}</div>}
            {sizes.new && <div className="layer new" style={place(sizes.new)}>{picture('new')}</div>}
          </Near>
          <ChangeMarks size={size} sides={['old', 'new']} changes={changes} pages={pages} at={at} onPick={onPick} />
        </ComparePage>
      </div>
    );
  }
  return (
    <div className="compare-row">
      {(['old', 'new'] as const).map((side) => (
        <ComparePage key={side} size={sizes[side] ?? sizes[side === 'old' ? 'new' : 'old']!} scale={scale} title={title(side)}>
          {sizes[side] && <><Near>{picture(side)}</Near><ChangeMarks size={sizes[side]} sides={[side]} changes={changes} pages={pages} at={at} onPick={onPick} /></>}
        </ComparePage>
      ))}
    </div>
  );
});

/** The changes on each row, so that a row is drawn again only when one of its own changes is chosen. */
function changesByRow(pairs: Pair[], changes: Change[]): Change[][] {
  const [olds, news] = [new Map<number, Change[]>(), new Map<number, Change[]>()];
  const put = (map: Map<number, Change[]>, page: number, change: Change) => map.set(page, [...(map.get(page) ?? []), change]);
  for (const change of changes) {
    for (const { page } of change.old.spots) put(olds, page, change);
    for (const { page } of change.new.spots) put(news, page, change);
  }
  return pairs.map((pair) => {
    const own = [...new Set([...(olds.get(pair.old ?? 0) ?? []), ...(news.get(pair.new ?? 0) ?? [])])];
    return own.length ? own : NO_CHANGES;
  });
}

/** Both files beside each other in one window, so they always move together. */
export function CompareEditor(props: PairProps<CompareOptions>) {
  const { lang, docs, options, set, send } = props;
  const [old, now] = [docs[0]!, docs[1]!];
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [step, setStep] = useState(ZOOMS.indexOf(1));
  const [above, setAbove] = useState(false);
  useComparison(props);
  useEffect(() => {
    const element = box.current!;
    const watcher = new ResizeObserver(() => setRoom(element.clientWidth));
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);

  const result = currentResult(docs, options);
  const { at } = options;
  const changes = result?.changes ?? NO_CHANGES;
  // Until the result is there, the pages stand in order.
  const pairs = useMemo(() => result?.pairs ?? Array.from({ length: Math.max(old.pages.length, now.pages.length) }, (_, i): Pair => ({ old: old.pages[i] ? i + 1 : null, new: now.pages[i] ? i + 1 : null })), [result, old, now]);
  const byRow = useMemo(() => changesByRow(pairs, changes), [pairs, changes]);
  const widest = useMemo(() => Math.max(...[...old.pages, ...now.pages].map((page) => page.width)), [old, now]);
  const inside = Math.max(room - 2 * GAP, 200);
  const scale = Math.min(LARGEST, (above ? inside : (inside - GAP) / 2) / widest) * ZOOMS[step]!;

  useEffect(() => {
    const stage = box.current!;
    const change = changes.find((entry) => entry.id === at);
    const mark = change && stage.querySelector(`[data-change="${change.id}"][data-side="${change.kind === 'removed' ? 'old' : 'new'}"]`);
    if (!mark) return;
    stage.scrollIntoView({ block: 'nearest' });
    const [outer, inner] = [stage.getBoundingClientRect(), mark.getBoundingClientRect()];
    stage.scrollBy(0, inner.top - outer.top - Math.max(40, (outer.height - inner.height) / 2));
  }, [at, changes, above]);

  const [pick] = useState(() => (id: number) => set({ at: id }));
  const move = (by: -1 | 1) => {
    const place = changes.findIndex((change) => change.id === at);
    const next = place < 0 ? (by > 0 ? 0 : changes.length - 1) : (place + by + changes.length) % changes.length;
    set({ at: changes[next]!.id });
  };
  return (
    <div className="editor compare" data-above={above || undefined}>
      <CompareBar lang={lang} count={changes.length} at={at} above={above} zoom={ZOOMS[step]!} canOut={step > 0} canIn={step < ZOOMS.length - 1} onStep={move} onAbove={setAbove} onSwap={() => send({ type: 'shift-file', id: now.id, by: -1 })} onZoom={(by) => setStep(step + by)} />
      <CompareNames lang={lang} names={{ old: old.name, new: now.name }} onClose={(side) => send({ type: 'remove-file', id: side === 'old' ? old.id : now.id })} />
      <div className="stage compare-stage" ref={box} tabIndex={0} role="region" aria-label={COMPARE_WORDS[lang].toolbar}>
        {room > 0 && pairs.map((pair, i) => (
          <Row key={`${pair.old}/${pair.new}`} lang={lang} old={old} now={now} pair={pair} changes={byRow[i]!} at={byRow[i]!.some((change) => change.id === at) ? at : null} above={above} scale={scale} onPick={pick} />
        ))}
      </div>
    </div>
  );
}
