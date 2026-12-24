import type { Area, PageText } from '../layout/page.ts';
import { diff, type Edit } from './diff.ts';
import { pairPages, type Pair } from './pairs.ts';
import { areasOf, textOf, tokensOf, type Token } from './tokens.ts';

/** What is different between an old and a new file. */

/** Places on one page. A place without width shows where the other file has more. */
export interface Spot { page: number; areas: Area[] }
export interface Side { text: string; spots: Spot[] }
/** "changed" has something on both sides. */
export interface Change { id: number; kind: 'added' | 'removed' | 'changed'; old: Side; new: Side }
/** "empty" names the pages without any text. Words cannot say if they are different. */
export interface Comparison { pairs: Pair[]; changes: Change[]; empty: { old: number[]; new: number[] } }
export type CompareMode = 'words' | 'look';

/** Two changes with fewer equal letters than this between them can become one. */
const SHORT = 30;

const keysOf = (olds: Token[], news: Token[]): [number[], number[]] => {
  const numbers = new Map<string, number>();
  const numberOf = ({ key }: Token) => numbers.get(key) ?? numbers.set(key, numbers.size).get(key)!;
  return [olds.map(numberOf), news.map(numberOf)];
};
/** Counts the letters between two words. It adds them up only once. */
function counter(tokens: Token[]): (from: number, to: number) => number {
  let sum = 0;
  const sums = [0, ...tokens.map(({ text }) => (sum += text.length))];
  return (from, to) => sums[to]! - sums[from]!;
}

/** New text has a few words in common with the old text by chance. Such a word between two larger changes makes them hard to read. */
function joinNear(edits: Edit[], olds: Token[], news: Token[]): Edit[] {
  const [inOld, inNew] = [counter(olds), counter(news)];
  const size = (edit: Edit) => Math.max(inOld(edit.a, edit.aEnd), inNew(edit.b, edit.bEnd));
  const out: Edit[] = [];
  for (const edit of edits) {
    let next = edit;
    for (let last = out.at(-1); last; last = out.at(-1)) {
      const between = inOld(last.aEnd, next.a);
      if (between > SHORT || between > size(last) || between > size(next)) break;
      next = { ...next, a: last.a, b: last.b };
      out.pop();
    }
    out.push(next);
  }
  return out;
}

/** "The buyer pays. [The seller sends. ]The buyer signs." and "The buyer pays. The [seller sends. The ]buyer signs." say the same. The first one is easier to read. */
const ENDS = /[.!?;:。！？；：]["”’)]?$/;
function atStart(edit: Edit, before: Edit | undefined, olds: Token[], news: Token[]): Edit {
  const [list, from, to] = edit.a === edit.aEnd ? [news, edit.b, edit.bEnd] : [olds, edit.a, edit.aEnd];
  if (edit.a !== edit.aEnd && edit.b !== edit.bEnd) return edit;
  const room = before ? edit.a - before.aEnd - 1 : Math.min(edit.a, edit.b);
  const moved = (by: number): Edit => ({ a: edit.a - by, aEnd: edit.aEnd - by, b: edit.b - by, bEnd: edit.bEnd - by });
  let sentence = 0;
  for (let by = 0; by <= room && (by === 0 || list[from - by]!.key === list[to - by]!.key); by += 1) {
    if (list[from - by]!.first) return moved(by);
    if (!sentence && ENDS.test(list[from - by - 1]?.text ?? '')) sentence = by;
  }
  return moved(sentence);
}

/** The pages that only one file has. */
interface Lone { old: Set<number>; new: Set<number> }
const loneOf = (pairs: Pair[]): Lone => ({ old: new Set(pairs.flatMap((pair) => (pair.new === null ? [pair.old!] : []))), new: new Set(pairs.flatMap((pair) => (pair.old === null ? [pair.new!] : []))) });

/** The place beside a whole new page says nothing. The empty place on the screen shows it. */
function withoutGap(draft: Draft, lone: Lone): Draft {
  const [side, other] = draft.kind === 'added' ? ['new', 'old'] as const : ['old', 'new'] as const;
  return draft.kind !== 'changed' && draft[side].spots.every((spot) => lone[side].has(spot.page)) ? { ...draft, [other]: { text: '', spots: [] } } : draft;
}

/** The words of a page that only one file has are a change of their own, also when the text beside them changed too. */
function apart(edit: Edit, olds: Token[], news: Token[], lone: Lone): Edit[] {
  if (edit.a === edit.aEnd || edit.b === edit.bEnd) return [edit];
  let { a, aEnd, b, bEnd } = edit;
  while (a < aEnd && lone.old.has(olds[a]!.page)) a += 1;
  while (aEnd > a && lone.old.has(olds[aEnd - 1]!.page)) aEnd -= 1;
  while (b < bEnd && lone.new.has(news[b]!.page)) b += 1;
  while (bEnd > b && lone.new.has(news[bEnd - 1]!.page)) bEnd -= 1;
  const parts = [{ a: edit.a, aEnd: a, b: edit.b, bEnd: edit.b }, { a, aEnd: a, b: edit.b, bEnd: b }, { a, aEnd, b, bEnd }, { a: aEnd, aEnd, b: bEnd, bEnd: edit.bEnd }, { a: aEnd, aEnd: edit.aEnd, b: edit.bEnd, bEnd: edit.bEnd }];
  return parts.filter((part) => part.a < part.aEnd || part.b < part.bEnd);
}

function spotsOf(tokens: Token[]): Spot[] {
  const pages = [...new Set(tokens.map((token) => token.page))];
  return pages.map((page) => ({ page, areas: areasOf(tokens.filter((token) => token.page === page)) }));
}

/** The words of one side, or the place between two words when this side has none. */
function sideOf(tokens: Token[], from: number, to: number): Side {
  if (from < to) return { text: textOf(tokens.slice(from, to)), spots: spotsOf(tokens.slice(from, to)) };
  const [before, after] = [tokens[from - 1], tokens[from]];
  const next = after && (after.first || !before) ? after : null;
  const near = next ?? before;
  if (!near) return { text: '', spots: [] };
  const area = next ? next.areas[0]! : before!.areas.at(-1)!;
  const x = next ? area.x : area.right;
  return { text: '', spots: [{ page: near.page, areas: [{ ...area, x, right: x }] }] };
}

type Draft = Omit<Change, 'id'>;
const kindOf = (edit: Edit): Change['kind'] => (edit.a === edit.aEnd ? 'added' : edit.b === edit.bEnd ? 'removed' : 'changed');

function draftsOf(olds: Token[], news: Token[], edits: Edit[]): Draft[] {
  return edits.map((edit) => ({ kind: kindOf(edit), old: sideOf(olds, edit.a, edit.aEnd), new: sideOf(news, edit.b, edit.bEnd) }));
}

/** What a number at the edge counts: "page 0" is the number of its own page, "page 4" is 4 more, and "pages" is the number of all pages. */
function counts(tokens: Token[], all: number): (string | null)[] {
  return tokens.map(({ text, page }, i) => {
    if (!/^\d+$/.test(text)) return null;
    // On the last page both are the same number. The first one is then the number of the page.
    const isAll = Number(text) === all && (all !== page || tokens.slice(0, i).some((other) => other.text === text));
    return isAll ? 'pages' : `page ${Number(text) - page}`;
  });
}

/** Page numbers move with their pages. That is no change, and neither is the number of all pages. */
function withoutCounting(olds: Token[], news: Token[], pages: { old: number; new: number }): [Token[], Token[]] {
  const [a, b] = [counts(olds, pages.old), counts(news, pages.new)];
  const same = (tokens: Token[], own: (string | null)[], other: (string | null)[]) => tokens.map((token, i) => (own[i] && other.includes(own[i]!) ? { ...token, key: own[i]! } : token));
  return [same(olds, a, b), same(news, b, a)];
}

/** The same change at the edge of many pages is one change with many places. */
function gathered(drafts: Draft[]): Draft[] {
  const out = new Map<string, Draft>();
  for (const draft of drafts) {
    const name = JSON.stringify([draft.kind, draft.old.text, draft.new.text]);
    const known = out.get(name);
    if (known) for (const side of ['old', 'new'] as const) known[side].spots.push(...draft[side].spots);
    else out.set(name, draft);
  }
  return [...out.values()];
}

const firstPair = (pairs: Pair[], change: Draft): number =>
  pairs.findIndex((pair) => (pair.new !== null && pair.new === change.new.spots[0]?.page) || (pair.old !== null && pair.old === change.old.spots[0]?.page));

/** Puts the changes in reading order and gives them numbers. */
function numbered(pairs: Pair[], drafts: Draft[]): Change[] {
  const places = drafts.map((draft, i) => ({ draft, at: firstPair(pairs, draft), i }));
  return places.sort((a, b) => a.at - b.at || a.i - b.i).map(({ draft }, i) => ({ ...draft, id: i + 1 }));
}

const wholePage = ({ width, height }: Pick<PageText, 'width' | 'height'>): Area => ({ x: 0, y: 0, right: width, bottom: height });

/** A page that only one file has. Words show it already when it has any. */
export function lonePages(pairs: Pair[], olds: Pick<PageText, 'width' | 'height'>[], news: Pick<PageText, 'width' | 'height'>[], isWanted: (side: 'old' | 'new', page: number) => boolean): Draft[] {
  const nothing: Side = { text: '', spots: [] };
  return pairs.flatMap((pair): Draft[] => {
    if (pair.old === null && isWanted('new', pair.new!)) return [{ kind: 'added', old: nothing, new: { text: '', spots: [{ page: pair.new!, areas: [wholePage(news[pair.new! - 1]!)] }] } }];
    if (pair.new === null && isWanted('old', pair.old!)) return [{ kind: 'removed', new: nothing, old: { text: '', spots: [{ page: pair.old!, areas: [wholePage(olds[pair.old! - 1]!)] }] } }];
    return [];
  });
}

export function compareWords(olds: PageText[], news: PageText[]): Comparison {
  const [before, after] = tokensOf([olds, news]) as [ReturnType<typeof tokensOf>[number], ReturnType<typeof tokensOf>[number]];
  const edits = diff(...keysOf(before.text, after.text));
  const shared = new Map<number, Map<number, number>>();
  let [a, b] = [0, 0];
  for (const edit of [...edits, { a: before.text.length, aEnd: 0, b: 0, bEnd: 0 }]) {
    for (; a < edit.a; [a, b] = [a + 1, b + 1]) {
      const row = shared.get(before.text[a]!.page) ?? shared.set(before.text[a]!.page, new Map()).get(before.text[a]!.page)!;
      row.set(after.text[b]!.page, (row.get(after.text[b]!.page) ?? 0) + 1);
    }
    [a, b] = [edit.aEnd, edit.bEnd];
  }
  const pairs = pairPages(olds.length, news.length, shared);
  const onlyOne = loneOf(pairs);
  const near = joinNear(edits, before.text, after.text).flatMap((edit) => apart(edit, before.text, after.text, onlyOne));
  const text = draftsOf(before.text, after.text, near.map((edit, i) => atStart(edit, near[i - 1], before.text, after.text))).map((draft) => withoutGap(draft, onlyOne));
  const edges = pairs.flatMap((pair) => {
    if (pair.old === null || pair.new === null) return [];
    const [x, y] = withoutCounting(before.edges[pair.old - 1]!, after.edges[pair.new - 1]!, { old: olds.length, new: news.length });
    return draftsOf(x, y, joinNear(diff(...keysOf(x, y)), x, y));
  });
  const empty = { old: before.empty, new: after.empty };
  const withText = { old: new Set(before.text.map(({ page }) => page)), new: new Set(after.text.map(({ page }) => page)) };
  const lone = lonePages(pairs, olds, news, (side, page) => !withText[side].has(page));
  return { pairs, changes: numbered(pairs, [...text, ...gathered(edges), ...lone]), empty };
}

/** The changes that pictures of the pages show. "found" has the different places for each pair of pages. */
export function compareLooks(base: Comparison, olds: Pick<PageText, 'width' | 'height'>[], news: Pick<PageText, 'width' | 'height'>[], found: { pair: Pair; old: Area[]; new: Area[] }[]): Comparison {
  const seen = found.flatMap(({ pair, ...areas }): Draft[] => (areas.old.length || areas.new.length ? [{
    kind: 'changed', old: { text: '', spots: [{ page: pair.old!, areas: areas.old }] }, new: { text: '', spots: [{ page: pair.new!, areas: areas.new }] },
  }] : []));
  return { ...base, changes: numbered(base.pairs, [...seen, ...lonePages(base.pairs, olds, news, () => true)]) };
}
