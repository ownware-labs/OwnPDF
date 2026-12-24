import type { FileFormat, FileKind } from '../core/types.ts';

/** The face of a document whose pages are not known yet: a drawing of its kind, and its type in words. */

const GREY = '#B9C6C0';
const DARK = '#5C7068';
const lines = (x: number, y: number, w: number, n: number) => Array.from({ length: n }, (_, i) => <rect key={i} x={x} y={y + i * 11} width={i % 4 === 3 ? w * 0.6 : w} height="5" fill={GREY} />);

const DRAWINGS: Record<Exclude<FileKind, 'pdf' | 'image'>, { height: number; drawing: React.ReactNode }> = {
  text: { height: 297, drawing: <><rect x="24" y="28" width="100" height="10" fill={DARK} />{lines(24, 54, 162, 13)}</> },
  sheet: { height: 297, drawing: <><rect x="20" y="28" width="170" height="16" fill="#CFE3D8" /><path d={`${Array.from({ length: 11 }, (_, i) => `M20 ${28 + i * 16}h170`).join('')}${[20, 62.5, 105, 147.5, 190].map((x) => `M${x} 28v160`).join('')}`} stroke={GREY} strokeWidth="2" fill="none" /></> },
  slides: { height: 118, drawing: <><rect x="14" y="13" width="90" height="10" fill={DARK} />{lines(14, 35, 80, 4)}<path d="M120 82V52h14v30zM140 82V34h14v48zM160 82V44h14v38z" fill="#8FB8A4" /></> },
  web: { height: 297, drawing: <><rect x="20" y="24" width="170" height="60" fill="#BFD9E6" /><rect x="20" y="98" width="110" height="10" fill={DARK} />{lines(20, 122, 170, 8)}</> },
};

export function DocumentSheet({ kind, format }: { kind: Exclude<FileKind, 'pdf' | 'image'>; format: FileFormat }) {
  const { height, drawing } = DRAWINGS[kind];
  return (
    <svg className="document" viewBox={`0 0 210 ${height}`} aria-hidden="true">
      {drawing}
      <text x="22" y={height - 14} fontSize={height > 200 ? 34 : 22}>{format.toUpperCase()}</text>
    </svg>
  );
}
