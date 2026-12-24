import { around, type Area, type Rule } from './page.ts';

/** Finds tables that are drawn with lines. */

export interface GridCell extends Area { row: number; col: number; rows: number; cols: number }
export interface Grid extends Area { xs: number[]; ys: number[]; cells: GridCell[] }

const NEAR = 3;
/** A drawing with more lines than this is no table. The work would grow with the square of the number. */
const MAX_PAIRS = 4_000_000;

/** Puts values that are nearly the same together. */
function steps(values: number[]): number[] {
  const out: number[] = [];
  for (const value of [...values].sort((a, b) => a - b)) if (!out.length || value - out.at(-1)! > NEAR) out.push(value);
  return out;
}

/** Groups of lines that touch each other. */
function groups(level: Rule[], upright: Rule[]): { level: Rule[]; upright: Rule[] }[] {
  const parent = [...level, ...upright].map((_, i) => i);
  const root = (i: number): number => {
    let at = i;
    while (parent[at] !== at) at = parent[at] = parent[parent[at]!]!;
    return at;
  };
  for (const [i, h] of level.entries()) {
    for (const [k, v] of upright.entries()) {
      if (v.x >= h.x - NEAR && v.x <= h.right + NEAR && h.y >= v.y - NEAR && h.y <= v.bottom + NEAR) parent[root(i)] = root(level.length + k);
    }
  }
  const found = new Map<number, { level: Rule[]; upright: Rule[] }>();
  const group = (i: number) => found.get(root(i)) ?? found.set(root(i), { level: [], upright: [] }).get(root(i))!;
  for (const [i, h] of level.entries()) group(i).level.push(h);
  for (const [k, v] of upright.entries()) group(level.length + k).upright.push(v);
  return [...found.values()];
}

/** Cells with no line between them are one cell. */
function cellsOf(xs: number[], ys: number[], level: Rule[], upright: Rule[]): GridCell[] {
  const [rows, cols] = [ys.length - 1, xs.length - 1];
  const wall = (row: number, col: number) => upright.some((v) => Math.abs(v.x - xs[col]!) <= NEAR && v.y <= (ys[row]! + ys[row + 1]!) / 2 && v.bottom >= (ys[row]! + ys[row + 1]!) / 2);
  const floor = (row: number, col: number) => level.some((h) => Math.abs(h.y - ys[row]!) <= NEAR && h.x <= (xs[col]! + xs[col + 1]!) / 2 && h.right >= (xs[col]! + xs[col + 1]!) / 2);
  const seen = new Set<number>();
  const out: GridCell[] = [];
  const add = (row: number, col: number, down: number, across: number) => out.push({ row, col, rows: down, cols: across, x: xs[col]!, right: xs[col + across]!, y: ys[row]!, bottom: ys[row + down]! });
  for (let start = 0; start < rows * cols; start += 1) {
    if (seen.has(start)) continue;
    seen.add(start);
    const part = [start];
    for (const at of part) {
      const [row, col] = [Math.floor(at / cols), at % cols];
      const next = [
        col + 1 < cols && !wall(row, col + 1) ? at + 1 : -1, col > 0 && !wall(row, col) ? at - 1 : -1,
        row + 1 < rows && !floor(row + 1, col) ? at + cols : -1, row > 0 && !floor(row, col) ? at - cols : -1,
      ];
      for (const cell of next) if (cell >= 0 && !seen.has(cell)) part.push((seen.add(cell), cell));
    }
    const [downs, acrosses] = [part.map((at) => Math.floor(at / cols)), part.map((at) => at % cols)];
    const [row, col] = [Math.min(...downs), Math.min(...acrosses)];
    const [down, across] = [Math.max(...downs) - row + 1, Math.max(...acrosses) - col + 1];
    // A cell with a corner in it cannot be shown in a table, so its parts stay apart.
    if (down * across === part.length) add(row, col, down, across);
    else for (const at of part) add(Math.floor(at / cols), at % cols, 1, 1);
  }
  return out.sort((a, b) => a.row - b.row || a.col - b.col);
}

export function gridsOf(rules: Rule[]): Grid[] {
  const [level, upright] = [rules.filter((rule) => rule.right - rule.x > rule.bottom - rule.y), rules.filter((rule) => rule.right - rule.x <= rule.bottom - rule.y)];
  if (level.length * upright.length > MAX_PAIRS) return [];
  const grids = groups(level, upright).flatMap((group) => {
    if (!group.level.length || !group.upright.length) return [];
    const box = around([...group.level, ...group.upright]);
    // Many tables have no line at the left and the right side.
    const [xs, ys] = [steps([...group.upright.map((v) => v.x), box.x, box.right]), steps([...group.level.map((h) => h.y), box.y, box.bottom])];
    if ((xs.length - 1) * (ys.length - 1) < 2 || xs.length < 2 || ys.length < 2) return [];
    return [{ ...box, xs, ys, cells: cellsOf(xs, ys, group.level, group.upright) }];
  });
  // A table inside a cell of another table stays text in that cell.
  const inside = (a: Grid, b: Grid) => a !== b && a.x >= b.x - NEAR && a.right <= b.right + NEAR && a.y >= b.y - NEAR && a.bottom <= b.bottom + NEAR;
  return grids.filter((grid) => grid.cells.length > 1 && !grids.some((other) => other.cells.length > 1 && inside(grid, other)));
}
