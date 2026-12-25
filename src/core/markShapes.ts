import type { InkMark, ShapeMark, Unit } from './marks.ts';

/** Turns a mark into an SVG path. The screen and the PDF both draw this path, so they look the same. */

export interface Paint { stroke: string | null; line: number; fill: string | null; opacity: number; multiply: boolean }

const n = (value: number): string => String(Math.round(value * 100) / 100);
/** A quarter circle as a curve needs this share of the radius. */
const ROUND = 0.5523;

function ellipse(x: number, y: number, width: number, height: number): string {
  const [rx, ry] = [width / 2, height / 2];
  const [cx, cy] = [x + rx, y + ry];
  const [kx, ky] = [rx * ROUND, ry * ROUND];
  const curve = (...points: number[]) => `C${points.map(n).join(' ')}`;
  return `M${n(cx - rx)} ${n(cy)}${curve(cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry)}${curve(cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy)}`
    + `${curve(cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry)}${curve(cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy)}Z`;
}

function arrow([x1, y1]: Unit, [x2, y2]: Unit, line: number): string {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const size = Math.max(8, line * 4);
  const side = (turn: number) => `${n(x2 - size * Math.cos(angle + turn))} ${n(y2 - size * Math.sin(angle + turn))}`;
  return `M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}M${side(0.5)}L${n(x2)} ${n(y2)}L${side(-0.5)}`;
}

/** A pen line through the middle of each pair of points, so corners become round. */
function penLine(points: Unit[]): string {
  const [first, ...rest] = points;
  if (!first) return '';
  if (!rest.length) return `M${n(first[0])} ${n(first[1])}L${n(first[0] + 0.01)} ${n(first[1])}`;
  let path = `M${n(first[0])} ${n(first[1])}`;
  for (let i = 0; i < rest.length - 1; i += 1) {
    const [a, b] = [rest[i]!, rest[i + 1]!];
    path += `Q${n(a[0])} ${n(a[1])} ${n((a[0] + b[0]) / 2)} ${n((a[1] + b[1]) / 2)}`;
  }
  const last = rest[rest.length - 1]!;
  return `${path}L${n(last[0])} ${n(last[1])}`;
}

export function markPath(mark: ShapeMark | InkMark): string {
  const { x, y, width, height } = mark;
  const at = ([ux, uy]: Unit): Unit => [x + ux * width, y + uy * height];
  const lineTo = (...points: Unit[]) => points.map((point, i) => `${i ? 'L' : 'M'}${at(point).map(n).join(' ')}`).join('');
  if (mark.kind === 'ink') return mark.strokes.map((stroke) => penLine(stroke.map(at))).join('');
  switch (mark.shape) {
    case 'rect': case 'highlight': case 'area': return `${lineTo([0, 0], [1, 0], [1, 1], [0, 1])}Z`;
    case 'ellipse': return ellipse(x, y, width, height);
    case 'line': return lineTo(mark.from, mark.to);
    case 'arrow': return arrow(at(mark.from), at(mark.to), mark.line);
    case 'check': return lineTo([0.08, 0.55], [0.38, 0.88], [0.92, 0.12]);
    case 'cross': return lineTo([0.12, 0.12], [0.88, 0.88]) + lineTo([0.88, 0.12], [0.12, 0.88]);
  }
}

export function paintOf(mark: ShapeMark | InkMark): Paint {
  if (mark.kind === 'shape' && mark.shape === 'highlight') return { stroke: null, line: 0, fill: mark.color, opacity: mark.opacity, multiply: true };
  return { stroke: mark.line > 0 ? mark.color : null, line: mark.line, fill: mark.kind === 'shape' ? mark.fill : null, opacity: mark.opacity, multiply: false };
}

/** A speech bubble in a box of 22 by 22 points. */
export const NOTE_PATH = 'M2 2H20V15H11L6 20V15H2Z';
export const NOTE_LINES = 'M5.5 6.5H16.5M5.5 10.5H13';

/** "#1D6652" as three shares from 0 to 1. */
export function rgbParts(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((part) => part / 255) as [number, number, number];
}
