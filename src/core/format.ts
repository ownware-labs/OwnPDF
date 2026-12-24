export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes;
  let unit = -1;
  do { value /= 1000; unit += 1; } while (value >= 999.5 && unit < units.length - 1);
  return `${value < 10 ? Math.round(value * 10) / 10 : Math.round(value)} ${units[unit]}`;
}

const PAPERS: [string, number, number][] = [['A3', 297, 420], ['A4', 210, 297], ['A5', 148, 210], ['Letter', 216, 279], ['Legal', 216, 356]];

/** "A4", "Letter" or a size such as "80 x 165 mm". */
export function paperName(widthPt: number, heightPt: number): string {
  const mm = [widthPt, heightPt].map((pt) => (pt * 25.4) / 72) as [number, number];
  const [short, long] = mm[0] < mm[1] ? mm : [mm[1], mm[0]];
  const known = PAPERS.find(([, w, h]) => Math.abs(short - w) < 2.5 && Math.abs(long - h) < 2.5);
  return known ? known[0] : `${Math.round(mm[0])} x ${Math.round(mm[1])} mm`;
}

/** How much smaller the new file is, from 0 to 99. A file never becomes 100% smaller. */
export const savedPercent = (before: number, after: number): number => Math.min(99, Math.max(0, Math.round((1 - after / before) * 100)));
