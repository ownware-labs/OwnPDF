const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

export const baseName = (name: string): string => name.replace(/\.[^.\\/]{1,5}$/, '') || name;

/** Makes a name that Windows, macOS and Linux all accept. */
export function safeName(text: string, fallback = 'document'): string {
  const clean = Array.from(text.normalize('NFC'))
    .map((char) => (/[<>:"/\\|?*]/.test(char) || char.charCodeAt(0) < 32 ? ' ' : char))
    .join('').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
  const short = Array.from(clean).slice(0, 120).join('').trim();
  if (!short) return fallback;
  return RESERVED.test(short) ? `${short} file` : short;
}

export function withExtension(text: string, extension: string, fallback?: string): string {
  const suffix = `.${extension}`;
  const stem = text.toLowerCase().endsWith(suffix) ? text.slice(0, -suffix.length) : text;
  return safeName(stem, fallback) + suffix;
}

/** Adds (2), (3) to repeated names. Compares without case, as Windows does. */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const end = dot > 0 ? name.slice(dot) : '';
    let next = name;
    for (let n = 2; used.has(next.toLowerCase()); n += 1) next = `${stem} (${n})${end}`;
    used.add(next.toLowerCase());
    return next;
  });
}

/** Page numbers with leading zeros, so files sort in page order. */
export const padPage = (page: number, pageCount: number): string => String(page).padStart(String(pageCount).length, '0');

/** "Report 01-12.pdf". Joined ranges get the first and last page only. */
export function rangeName(base: string, pages: number[], pageCount: number): string {
  const [first, last] = [padPage(pages[0]!, pageCount), padPage(pages[pages.length - 1]!, pageCount)];
  return withExtension(`${base} ${first === last ? first : `${first}-${last}`}`, 'pdf');
}
