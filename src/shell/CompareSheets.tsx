import type { ReactNode } from 'react';
import type { Change } from '../core/compare/comparison.ts';
import { seenArea } from '../core/compare/report.ts';
import type { Lang } from '../core/tool.ts';
import type { PageFacts } from '../core/types.ts';
import { COMPARE_WORDS } from '../i18n/compare.ts';
import { READER_WORDS } from '../i18n/reader.ts';
import { Square } from './EditorBar.tsx';
import { Glyph } from './glyphs.tsx';

/** The parts of the compare screen. */

export type SideName = 'old' | 'new';

/** The marks on one page. The list beside the pages says the same in words, so readers of a screen skip these. */
export const ChangeMarks = ({ size, sides, changes, pages, at, onPick }: {
  size: PageFacts; sides: SideName[]; changes: Change[]; pages: Record<SideName, number | null>; at: number | null; onPick: (id: number) => void;
}) => (
  <svg className="change-marks" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
    {sides.flatMap((side) => changes.flatMap((change) => change[side].spots.filter((spot) => spot.page === pages[side]).map((spot) => (
      <g key={`${side} ${change.id}`} className={`change ${change.kind} ${change.old.text || change.new.text ? '' : 'pictured'} ${change[side].text || !(change.old.text || change.new.text) ? '' : 'gap'}`}
        data-change={change.id} data-side={side} data-chosen={change.id === at || undefined} onClick={() => onPick(change.id)}>
        {spot.areas.map(seenArea).map((area, i) => <rect key={i} x={area.x} y={area.y} width={area.right - area.x} height={area.bottom - area.y} />)}
      </g>
    ))))}
  </svg>
);

/** One page with its number. Without a page there is an empty place of the same size. */
export const ComparePage = ({ size, scale, title, children }: { size: PageFacts; scale: number; title: string; children?: ReactNode }) => (
  <figure className="compare-page" style={{ width: size.width * scale }}>
    <figcaption>{title}</figcaption>
    <div className={children ? 'page-sheet' : 'page-gap'} style={{ height: size.height * scale }}>{children}</div>
  </figure>
);

export function CompareBar({ lang, count, at, above, zoom, canOut, canIn, onStep, onAbove, onSwap, onZoom }: {
  lang: Lang; count: number; at: number | null; above: boolean; zoom: number; canOut: boolean; canIn: boolean;
  onStep: (by: -1 | 1) => void; onAbove: (on: boolean) => void; onSwap: () => void; onZoom: (by: -1 | 1) => void;
}) {
  const t = COMPARE_WORDS[lang];
  return (
    <div className="page-bar" role="toolbar" aria-label={t.toolbar}>
      <span className="group-acts">
        <Square glyph="left" label={t.previous} disabled={!count} onClick={() => onStep(-1)} />
        <span className="zoom">{t.place(at, count)}</span>
        <Square glyph="right" label={t.next} disabled={!count} onClick={() => onStep(1)} />
      </span>
      <span className="group-acts">
        <button type="button" className="named" aria-pressed={!above} aria-label={t.beside} title={t.beside} onClick={() => onAbove(false)}><Glyph name="beside" /><span>{t.beside}</span></button>
        <button type="button" className="named" aria-pressed={above} aria-label={t.above} title={t.above} onClick={() => onAbove(true)}><Glyph name="above" /><span>{t.above}</span></button>
      </span>
      <span className="group-acts">
        <Square glyph="swap" label={t.swap} onClick={onSwap} />
        <Square glyph="minus" label={READER_WORDS[lang].zoomOut} disabled={!canOut} onClick={() => onZoom(-1)} />
        <span className="zoom">{Math.round(zoom * 100)}%</span>
        <Square glyph="plus" label={READER_WORDS[lang].zoomIn} disabled={!canIn} onClick={() => onZoom(1)} />
      </span>
    </div>
  );
}

/** The names of both files. Each one can be taken away, so that another file can take its place. */
export const CompareNames = ({ lang, names, onClose }: { lang: Lang; names: Record<SideName, string>; onClose: (side: SideName) => void }) => {
  const t = COMPARE_WORDS[lang];
  return (
    <div className="compare-names">
      {(['old', 'new'] as const).map((side) => (
        <p key={side} className={side}><b>{t[side]}</b><span title={names[side]}>{names[side]}</span><Square glyph="close" label={t.close(names[side])} onClick={() => onClose(side)} /></p>
      ))}
    </div>
  );
};
