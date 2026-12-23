import type { CSSProperties } from 'react';

/** Example pages for the empty home screen, drawn to scale. */

const GREY = '#B9C6C0';
const DARK = '#5C7068';
const Bar = ({ x, y, w, h = 3.4, c = GREY }: { x: number; y: number; w: number; h?: number; c?: string }) => <rect x={x} y={y} width={w} height={h} fill={c} />;
const TextLines = ({ x, y, w, n, step = 7 }: { x: number; y: number; w: number; n: number; step?: number }) =>
  <>{Array.from({ length: n }, (_, i) => <Bar key={i} x={x} y={y + i * step} w={i % 5 === 4 ? w * 0.55 : w - ((i * 13) % 9)} />)}</>;

const Contract = () => (
  <>
    <Bar x={22} y={24} w={96} h={7} c={DARK} /><TextLines x={22} y={44} w={166} n={9} /><Bar x={22} y={118} w={54} h={4.6} c={DARK} /><TextLines x={22} y={130} w={166} n={11} />
    <path d="M24 262c12-26 18-22 15-6s10 3 14-4 7 10 14 2 9 1 18 0" fill="none" stroke="#24473B" strokeWidth="2.4" /><Bar x={22} y={268} w={70} h={1.4} c={DARK} /><Bar x={122} y={268} w={66} h={1.4} c={DARK} />
  </>
);
const Photo = () => (
  <>
    <rect x="14" y="14" width="251" height="134" fill="#BFD9E6" /><circle cx="206" cy="43" r="13" fill="#FFE08A" />
    <path d="M14 148v-40l61-39 50 30 45-22 95 43v28z" fill="#5E8F7B" /><TextLines x={14} y={160} w={251} n={3} step={8} />
  </>
);
const Receipt = () => (
  <>
    <Bar x={24} y={10} w={32} h={5} c={DARK} />
    {Array.from({ length: 13 }, (_, i) => <g key={i}><Bar x={8} y={24 + i * 7.5} w={26 + ((i * 7) % 11)} h={2.6} /><Bar x={60} y={24 + i * 7.5} w={12} h={2.6} /></g>)}
    {Array.from({ length: 20 }, (_, i) => <rect key={i} x={12 + i * 2.8} y="140" width={i % 3 ? 1 : 1.9} height="16" fill="#14261F" />)}
  </>
);

const KINDS = { contract: { w: 210, h: 297, Page: Contract }, photo: { w: 279, h: 216, Page: Photo }, receipt: { w: 80, h: 165, Page: Receipt } };

export function DrawnSheet({ kind, style }: { kind: keyof typeof KINDS; style: CSSProperties }) {
  const { w, h, Page } = KINDS[kind];
  return <svg className="sheet drawn" style={style} width={w * 0.9} height={h * 0.9} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><rect width={w} height={h} fill="var(--paper)" /><Page /></svg>;
}
