const PATHS = {
  left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6',
  turnRight: 'M20 12a8 8 0 1 1-3-6.2M20 3v4h-4', turnLeft: 'M4 12a8 8 0 1 0 3-6.2M4 3v4h4', close: 'M6 6l12 12M18 6L6 18',
  find: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  undo: 'M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3', copy: 'M9 9h11v11H9zM15 9V4H4v11h5', check: 'M5 13l5 5 9-11', download: 'M12 4v11M7 11l5 5 5-5M5 20h14', print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19', moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z',
} as const;

export type GlyphName = keyof typeof PATHS;
export const Glyph = ({ name }: { name: GlyphName }) => (
  <svg className="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);
