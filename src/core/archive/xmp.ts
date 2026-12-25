import type { Level } from './level.ts';
import type { Dict } from './objects.ts';

/** Reads the title and the other facts of a file, and writes them in the form that an archive file needs. */

export interface About { title: string; author: string; subject: string; keywords: string; creator: string; created: string | null }

const escape = (text: string): string => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '');

/** "D:20260304101500+08'00'" becomes "2026-03-04T10:15:00+08:00". */
export function isoDate(text: string): string | null {
  const [, year, month = '01', day = '01', hour = '00', minute = '00', second = '00', zone = ''] = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?(Z|[+-]\d\d'?(?:\d\d)?)?/.exec(text) ?? [];
  if (!year) return null;
  const [, sign, hours, minutes = '00'] = /^([+-])(\d\d)'?(\d\d)?/.exec(zone) ?? [];
  const fits = (text: string, least: number, most: number) => Number(text) >= least && Number(text) <= most;
  if (!(fits(month, 1, 12) && fits(day, 1, 31) && fits(hour, 0, 23) && fits(minute, 0, 59) && fits(second, 0, 59))) return null;
  return `${year}-${month}-${day}T${hour}:${minute}:${second}${sign && fits(hours!, 0, 23) && fits(minutes, 0, 59) ? `${sign}${hours}:${minutes}` : 'Z'}`;
}

const fact = (info: Dict, key: string): string => {
  const value = info[key];
  return typeof value === 'string' && value.startsWith('u:') ? value.slice(2) : '';
};

/** The old description can stand in two places. The first one is a list of settings, the second one is a text. */
export function aboutOf(info: Dict, xmp: string): About {
  const inside = (tag: string): string => {
    const found = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xmp)?.[1] ?? '';
    return found.replace(/<[^>]*>/g, ' ').replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code))).replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&').replace(/\s+/g, ' ').trim();
  };
  return {
    title: fact(info, '/Title') || inside('dc:title'), author: fact(info, '/Author') || inside('dc:creator'), subject: fact(info, '/Subject') || inside('dc:description'),
    keywords: fact(info, '/Keywords') || inside('pdf:Keywords'), creator: fact(info, '/Creator') || inside('xmp:CreatorTool'), created: isoDate(fact(info, '/CreationDate')),
  };
}

/** "now" is the time of the change, as in "2026-03-04T10:15:00Z". */
export function archiveXmp(about: About, level: Level, now: string): string {
  const list = (tag: string, kind: string, text: string) => (text ? `<${tag}><rdf:${kind}><rdf:li${kind === 'Alt' ? ' xml:lang="x-default"' : ''}>${escape(text)}</rdf:li></rdf:${kind}></${tag}>` : '');
  const plain = (tag: string, text: string) => (text ? `<${tag}>${escape(text)}</${tag}>` : '');
  const lines = [
    `<pdfaid:part>${level[0]}</pdfaid:part>`, `<pdfaid:conformance>${level[1]!.toUpperCase()}</pdfaid:conformance>`, '<dc:format>application/pdf</dc:format>',
    list('dc:title', 'Alt', about.title), list('dc:creator', 'Seq', about.author), list('dc:description', 'Alt', about.subject), plain('pdf:Keywords', about.keywords), '<pdf:Producer>OwnPDF</pdf:Producer>',
    plain('xmp:CreatorTool', about.creator), plain('xmp:CreateDate', about.created ?? now), plain('xmp:ModifyDate', now), plain('xmp:MetadataDate', now),
  ];
  return `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:xmp="http://ns.adobe.com/xap/1.0/">
${lines.filter(Boolean).join('\n')}
</rdf:Description></rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;
}

/** "2026-03-04T10:15:00+08:00" in the form of a PDF. */
export const pdfDate = (iso: string): string => `u:D:${iso.replace(/[-:T]/g, '').slice(0, 14)}${/[+-]\d\d:\d\d$/.test(iso) ? iso.slice(-6).replace(':', "'") : 'Z'}`;

/** The same facts for older readers. */
export function archiveInfo(about: About, now: string): Dict {
  const facts: [string, string][] = [['/Title', about.title], ['/Author', about.author], ['/Subject', about.subject], ['/Keywords', about.keywords], ['/Creator', about.creator], ['/Producer', 'OwnPDF']];
  return { ...Object.fromEntries(facts.filter(([, text]) => text).map(([key, text]) => [key, `u:${text}`])), '/CreationDate': pdfDate(about.created ?? now), '/ModDate': pdfDate(now) };
}
