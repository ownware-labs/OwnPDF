/** Small helpers for the XML files inside a Word, Excel or PowerPoint file. */

// XML 1.0 does not allow most control characters, and no half of a pair.
const NOT_ALLOWED = /[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu;
const SIGNS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

export const esc = (text: string): string => text.replaceAll(NOT_ALLOWED, '').replaceAll(/[&<>"]/g, (sign) => SIGNS[sign]!);
export const xmlFile = (body: string): string => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${body}`;

/** The names of the parts and their text. */
export type Parts = Record<string, string>;

const RELATIONS = 'http://schemas.openxmlformats.org/package/2006/relationships';
export const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export interface Relation { id: string; type: string; target: string; outside?: boolean }
export const relations = (list: Relation[]): string =>
  xmlFile(`<Relationships xmlns="${RELATIONS}">${list.map(({ id, type, target, outside }) => `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${esc(target)}"${outside ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`);

/** "types" gives the content type of each part. */
export const contentTypes = (types: Record<string, string>): string => xmlFile(
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>${Object.entries(types).map(([name, type]) => `<Override PartName="/${name}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`).join('')}</Types>`,
);
