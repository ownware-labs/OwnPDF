import type { ReactNode } from 'react';
import { NOTE_LINES, NOTE_PATH, markPath, paintOf } from '../core/markShapes.ts';
import { BASELINE, LINE_HEIGHT, type FieldMark, type Mark, type TextMark } from '../core/marks.ts';
import { placeLook } from '../core/request/looks.ts';
import type { PageFacts } from '../core/types.ts';
import { FONT_FAMILY, fontWeight } from './markFonts.ts';

/** Draws marks on the screen in the same way as src/engines/draw.ts draws them in the PDF. */

const INK = '#14261f';

function TextShape({ mark }: { mark: TextMark }) {
  const { x, y, width, height, size, align, angle } = mark;
  const at = { left: x, center: x + width / 2, right: x + width }[align];
  const anchor = { left: 'start', center: 'middle', right: 'end' } as const;
  return (
    <g transform={angle ? `rotate(${-angle} ${x + width / 2} ${y + height / 2})` : undefined} opacity={mark.opacity} fill={mark.color}
      fontFamily={FONT_FAMILY[mark.font]} fontSize={size} fontWeight={fontWeight(mark.font, mark.bold)} textAnchor={anchor[align]}>
      {mark.text.split('\n').map((line, i) => <text key={i} x={at} y={y + (i * LINE_HEIGHT + BASELINE) * size}>{line}</text>)}
    </g>
  );
}

function FieldShape({ mark }: { mark: FieldMark }) {
  const { x, y, width, height, field, options } = mark;
  const label = Math.max(6, Math.min(11, height * 0.6));
  if (field === 'radio') {
    const row = height / Math.max(options.length, 1);
    const side = Math.min(row * 0.8, 16);
    return (
      <g className="field-mark">
        {options.map((option, i) => (
          <g key={i}>
            <circle cx={x + side / 2} cy={y + (i + 0.5) * row} r={side / 2} />
            <text x={x + side + 6} y={y + (i + 0.5) * row + side * 0.28} fontSize={side * 0.8}>{option}</text>
          </g>
        ))}
      </g>
    );
  }
  return (
    <g className="field-mark">
      <rect x={x} y={y} width={width} height={height} />
      {field !== 'check' && <text className="hint" x={x + 4} y={y + Math.min(height / 2, 12) + label * 0.35} fontSize={label}>{mark.name}</text>}
      {field === 'choice' && <path d={`M${x + width - 14} ${y + height / 2 - 2}l4 5 4-5`} />}
    </g>
  );
}

export function MarkShape({ mark }: { mark: Mark }) {
  switch (mark.kind) {
    case 'text': return <TextShape mark={mark} />;
    case 'field': return <FieldShape mark={mark} />;
    case 'place': return <>{placeLook(mark).map((part) => <MarkShape key={part.id} mark={part} />)}</>;
    case 'picture': {
      const { x, y, width, height, angle } = mark;
      return <image href={mark.src} x={x} y={y} width={width} height={height} opacity={mark.opacity} preserveAspectRatio="none" transform={angle ? `rotate(${-angle} ${x + width / 2} ${y + height / 2})` : undefined} />;
    }
    case 'note': return <g transform={`translate(${mark.x} ${mark.y})`} stroke={INK} strokeWidth="1.2" strokeLinecap="round"><path d={NOTE_PATH} fill={mark.color} /><path d={NOTE_LINES} fill="none" /></g>;
    default: {
      const { stroke, line, fill, opacity } = paintOf(mark);
      return <path d={markPath(mark)} fill={fill ?? 'none'} stroke={stroke ?? 'none'} strokeWidth={line} opacity={opacity} strokeLinecap="round" strokeLinejoin="round" />;
    }
  }
}

const mixes = (mark: Mark): boolean => (mark.kind === 'shape' && mark.shape === 'highlight') || (mark.kind === 'picture' && mark.multiply);

/** An SVG mixes with the page below only as a whole, so marks that let the page shine through get their own SVG. */
export function MarksLayer({ marks, page, under, wrap }: { marks: Mark[]; page: PageFacts; under?: boolean; wrap?: (mark: Mark, shape: ReactNode) => ReactNode }) {
  const layers: Mark[][] = [];
  for (const mark of marks) {
    const last = layers[layers.length - 1];
    if (last && mixes(last[0]!) === mixes(mark)) last.push(mark);
    else layers.push([mark]);
  }
  return layers.map((layer, i) => (
    <svg key={i} className={under || mixes(layer[0]!) ? 'marks mix' : 'marks'} viewBox={`0 0 ${page.width} ${page.height}`} aria-hidden={wrap ? undefined : true}>
      {layer.map((mark) => <g key={mark.id}>{wrap ? wrap(mark, <MarkShape mark={mark} />) : <MarkShape mark={mark} />}</g>)}
    </svg>
  ));
}

/** One mark alone, as large as its frame. */
export const StillMark = ({ mark }: { mark: Mark }) => <svg className="still" viewBox={`${mark.x} ${mark.y} ${mark.width} ${mark.height}`} aria-hidden="true"><MarkShape mark={mark} /></svg>;
