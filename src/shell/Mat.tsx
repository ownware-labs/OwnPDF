import type { CSSProperties, ReactNode } from 'react';
import type { MatScale } from '../core/scale.ts';
import type { PageFacts, Turn } from '../core/types.ts';

export const Ruler = ({ stepPx, stepCm }: { stepPx: number; stepCm: number }) => (
  <div className="ruler" aria-hidden="true">
    {Array.from({ length: Math.ceil(1300 / stepPx) }, (_, i) => <span key={i} style={{ left: i * stepPx - 1 }}>{i ? i * stepCm : 'cm'}</span>)}
  </div>
);

export function Mat({ scale, note, over, busy, className = '', children }: {
  scale: MatScale; note?: string; over?: boolean; busy?: boolean; className?: string; children: ReactNode;
}) {
  return (
    <section className={`mat ${over ? 'over' : ''} ${className}`} style={{ '--sq': `${scale.squarePx}px` } as CSSProperties} inert={busy}>
      <Ruler stepPx={scale.squarePx * 2} stepCm={scale.squareCm * 2} />
      {children}
      {note && <p className="scale">{note}</p>}
    </section>
  );
}

/** One sheet of paper on the mat. The box has the size that the page takes after its turn. */
export function Paper({ page, turn, scale, sheets = 1, children }: { page: PageFacts; turn: Turn; scale: MatScale; sheets?: number; children?: ReactNode }) {
  const width = page.width * scale.pxPerPoint;
  const height = page.height * scale.pxPerPoint;
  const seen = turn % 180 ? { width: height, height: width } : { width, height };
  return (
    <span className="paper" style={seen}>
      {Array.from({ length: Math.min(sheets, 3) - 1 }, (_, i) => <span key={i} className="sheet under" style={{ translate: `${(i + 1) * 4}px ${(i + 1) * -4}px`, zIndex: -i }} />)}
      <span className="sheet top" style={{ width, height, rotate: `${turn}deg` }}>{children}</span>
    </span>
  );
}
