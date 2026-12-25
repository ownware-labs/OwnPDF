const PATHS = {
  left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6',
  turnRight: 'M20 12a8 8 0 1 1-3-6.2M20 3v4h-4', turnLeft: 'M4 12a8 8 0 1 0 3-6.2M4 3v4h4', close: 'M6 6l12 12M18 6L6 18',
  find: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  undo: 'M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3', copy: 'M9 9h11v11H9zM15 9V4H4v11h5', check: 'M5 13l5 5 9-11', download: 'M12 4v11M7 11l5 5 5-5M5 20h14', print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19', moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z',
  redo: 'M15 6l5 5-5 5M20 11H10a5 5 0 0 0 0 10h3', bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  text: 'M5 7V5h14v2M12 5v14M9 19h6', picture: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01', rect: 'M4 6h16v12H4z', ellipse: 'M12 6c5 0 8 2.700 8 6s-3 6-8 6-8-2.700-8-6 3-6 8-6z', line: 'M5 19L19 5', arrow: 'M5 19L19 5M10 5h9v9',
  words: 'M4 5h16M4 19h10M3 9h18v6H3zM7 12h10', area: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 9h6v6H9z',
  cross: 'M7 7l10 10M17 7L7 17', highlight: 'M9 15l-3 5h5l1-2M9 15l7-11 4 3-7 11zM4 20h2', draw: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4', note: 'M4 5h16v11h-9l-4 4v-4H4zM8 9h8M8 12h5',
  signature: 'M3 17c4-1 7-11 9-11 2.500 0-3 10-1 10s3-4 4.500-4 .5 3 2 3 2-1 3.500-1M4 21h16', initials: 'M4 18l4-12 4 12M5.500 14h5M15 18V8M13.500 18H19', date: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  name: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20c1-4 4-5 8-5s7 1 8 5',
  'field-text': 'M3 7h18v10H3zM7 10v4', 'field-check': 'M5 5h14v14H5zM8 12l3 3 5-6', 'field-radio': 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'field-choice': 'M3 7h18v10H3zM14 11l2 2 2-2',
  beside: 'M3 5h8v14H3zM13 5h8v14h-8z', above: 'M4 3h11v14H4zM9 7h11v14H9z', swap: 'M4 9h15M15 5l4 4-4 4M20 16H5M9 12l-4 4 4 4',
} as const;

export type GlyphName = keyof typeof PATHS;
export const Glyph = ({ name }: { name: GlyphName }) => (
  <svg className="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);
