import type { Doc, PageItem, Turn } from './types.ts';

/** Pure changes to the pages on the mat. Every function returns a new list. */

export const addTurn = (a: Turn, b: number): Turn => ((((a + b) % 360) + 360) % 360) as Turn;

/** Files in the order in which they first appear. */
export const fileOrder = (items: PageItem[]): string[] => [...new Set(items.map((item) => item.fileId))];

/** Takes all pages of a file, keeps their order, and puts them before another file (or at the end). */
export function moveFileBefore(items: PageItem[], fileId: string, beforeId: string | null): PageItem[] {
  if (fileId === beforeId) return items;
  const own = items.filter((item) => item.fileId === fileId);
  const rest = items.filter((item) => item.fileId !== fileId);
  const at = beforeId === null ? rest.length : rest.findIndex((item) => item.fileId === beforeId);
  return at < 0 ? items : [...rest.slice(0, at), ...own, ...rest.slice(at)];
}

export function shiftFile(items: PageItem[], fileId: string, by: -1 | 1): PageItem[] {
  const order = fileOrder(items);
  const at = order.indexOf(fileId);
  const next = at + by;
  if (at < 0 || next < 0 || next >= order.length) return items;
  return moveFileBefore(items, fileId, by === -1 ? order[next]! : (order[next + 1] ?? null));
}

export function sortByName(items: PageItem[], docs: Pick<Doc, 'id' | 'name'>[]): PageItem[] {
  const name = new Map(docs.map((doc) => [doc.id, doc.name]));
  const order = fileOrder(items).sort((a, b) =>
    (name.get(a) ?? '').localeCompare(name.get(b) ?? '', undefined, { numeric: true, sensitivity: 'base' }));
  return order.flatMap((id) => items.filter((item) => item.fileId === id));
}

export const turnWhere = (items: PageItem[], test: (item: PageItem) => boolean, by: number): PageItem[] =>
  items.map((item) => (test(item) ? { ...item, turn: addTurn(item.turn, by) } : item));

export function movePagesBefore(items: PageItem[], ids: ReadonlySet<string>, beforeId: string | null): PageItem[] {
  if (beforeId !== null && ids.has(beforeId)) return items;
  const moved = items.filter((item) => ids.has(item.id));
  const rest = items.filter((item) => !ids.has(item.id));
  const at = beforeId === null ? rest.length : rest.findIndex((item) => item.id === beforeId);
  return at < 0 ? items : [...rest.slice(0, at), ...moved, ...rest.slice(at)];
}

/** Moves each picked page one place. Pages at the edge stay, so a group keeps its shape there. */
export function shiftPicked(items: PageItem[], by: -1 | 1): PageItem[] {
  const list = by === -1 ? [...items] : [...items].reverse();
  for (let i = 1; i < list.length; i += 1) {
    const [before, here] = [list[i - 1]!, list[i]!];
    if (here.picked && !before.picked) [list[i - 1], list[i]] = [here, before];
  }
  return by === -1 ? list : list.reverse();
}

/** Copies each picked page and puts the copy after it. The copy becomes the picked one. */
export function duplicatePicked(items: PageItem[], newId: (item: PageItem) => string): PageItem[] {
  return items.flatMap((item) => (item.picked ? [{ ...item, picked: false }, { ...item, id: newId(item) }] : [item]));
}

export const pickWhere = (items: PageItem[], test: (item: PageItem, index: number) => boolean): PageItem[] =>
  items.map((item, index) => {
    const picked = test(item, index);
    return picked === item.picked ? item : { ...item, picked };
  });

/** A click changes one page. With an anchor (Shift key) it picks every page between the two. */
export function togglePick(items: PageItem[], id: string, anchorId: string | null): PageItem[] {
  const at = items.findIndex((item) => item.id === id);
  const anchor = anchorId === null ? -1 : items.findIndex((item) => item.id === anchorId);
  if (at < 0) return items;
  if (anchor < 0) return items.map((item, i) => (i === at ? { ...item, picked: !item.picked } : item));
  const [from, to] = at < anchor ? [at, anchor] : [anchor, at];
  return pickWhere(items, (item, i) => item.picked || (i >= from && i <= to));
}

/** The groups that the cuts make. */
export function cutGroups(items: PageItem[]): PageItem[][] {
  const groups: PageItem[][] = [[]];
  items.forEach((item, i) => {
    groups[groups.length - 1]!.push(item);
    if (item.cutAfter && i < items.length - 1) groups.push([]);
  });
  return groups.filter((group) => group.length);
}

export function chunk<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}
