import type { ReactNode } from 'react';

/** Parts for tool icons on a 45 x 49 field. White = your page, green = what the tool makes, yellow = where it cuts or marks. */

type Paint = 'p' | 'g' | 'y';
export const ToolIcon = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 45 49" aria-hidden="true">{children}</svg>;
export const Box = ({ x, y, w = 17, h = 24, paint = 'p' }: { x: number; y: number; w?: number; h?: number; paint?: Paint }) =>
  <rect className={`i-${paint}`} x={x} y={y} width={w} height={h} rx="1" />;
export const Lines = ({ x, y, w, n = 3, gap = 4 }: { x: number; y: number; w: number; n?: number; gap?: number }) =>
  <path className="i-s" d={Array.from({ length: n }, (_, i) => `M${x} ${y + i * gap}h${i === n - 1 ? w * 0.6 : w}`).join('')} />;
/** A line of text with a color behind it. */
export const Mark = ({ x, y, w, paint }: { x: number; y: number; w: number; paint: Paint }) => <rect className={`i-m i-${paint}`} x={x - 1} y={y - 1.5} width={w + 2} height="5" />;
export const Stroke = ({ d }: { d: string }) => <path className="i-l" d={d} />;
export const Cut = ({ d }: { d: string }) => <path className="i-cut" d={d} />;
export const Tag = ({ x, y, text, paint = 'p' }: { x: number; y: number; text: string; paint?: Paint }) => (
  <>
    <rect className={`i-${paint}`} x={x} y={y} width="26" height="12" rx="1.5" />
    <text className="i-t" x={x + 13} y={y + 9.2}>{text}</text>
  </>
);
